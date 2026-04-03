import React, { useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { XCircle, Eye, EyeOff, Save, ArrowRight } from 'lucide-react';

export type RecipeDraft = {
  name: string;
  ingredients: string[];
  steps: string[];
  raw_text_preview?: string;
  ocr_metadata?: {
    submitted_name?: string;
    line_count?: number;
    full_parse_score?: number;
    split_parse_score?: number;
    warnings?: string[];
  };
  [key: string]: unknown;
};

export type ReviewableRecipe = {
  id: string;
  name: string;
  originalFile: string;
  processedData: RecipeDraft;
  status: string;
  error?: string;
};

interface RecipeReviewModalProps {
  recipe: ReviewableRecipe;
  onApprove: (recipeId: string, recipeData: RecipeDraft) => void;
  onReject: (recipeId: string) => void;
  onClose: () => void;
  queuePosition?: number;
  queueTotal?: number;
}

export function RecipeReviewModal({
  recipe,
  onApprove,
  onReject,
  onClose,
  queuePosition,
  queueTotal,
}: RecipeReviewModalProps) {
  const [showRawText, setShowRawText] = useState(false);
  const [editedName, setEditedName] = useState(recipe.processedData?.name || recipe.name || '');
  const [editedIngredients, setEditedIngredients] = useState(
    (recipe.processedData?.ingredients || []).join('\n')
  );
  const [editedSteps, setEditedSteps] = useState(
    (recipe.processedData?.steps || []).join('\n\n')
  );

  const toList = (value: string) =>
    value
      .split(/\n+/)
      .map((item) => item.trim())
      .filter(Boolean);

  const handleApprove = async () => {
    await onApprove(recipe.id, {
      ...recipe.processedData,
      name: editedName.trim() || recipe.processedData?.name || recipe.name,
      ingredients: toList(editedIngredients),
      steps: editedSteps
        .split(/\n\s*\n/)
        .map((step) => step.replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    });
    onClose();
  };

  const handleReject = async () => {
    await onReject(recipe.id);
    onClose();
  };

  const ingredientCount = toList(editedIngredients).length;
  const stepCount = editedSteps
    .split(/\n\s*\n/)
    .map((step) => step.replace(/\s+/g, ' ').trim())
    .filter(Boolean).length;

  if (recipe.status === 'error') {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <Card className="w-full max-w-2xl mx-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-500" />
              Processing Error
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Failed to process recipe: {recipe.name}
            </p>
            {recipe.error && (
              <div className="bg-red-50 p-3 rounded text-sm text-red-800">
                {recipe.error}
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button variant="destructive" onClick={handleReject}>Discard</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[28px] border-0 shadow-2xl">
        <CardHeader className="border-b bg-background/95">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="rounded-full px-3 py-1">
                  Pending Save
                </Badge>
                {queueTotal && queueTotal > 1 ? (
                  <Badge variant="outline" className="rounded-full px-3 py-1">
                    Recipe {queuePosition ?? 1} of {queueTotal}
                  </Badge>
                ) : null}
              </div>
              <CardTitle className="text-2xl">Review Recipe Before Saving</CardTitle>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Confirm the title, ingredients, and steps, then save this recipe into your recipe library.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm lg:min-w-60">
              <div className="rounded-2xl border bg-muted/30 px-4 py-3">
                <div className="text-xs text-muted-foreground">Ingredients</div>
                <div className="mt-1 text-lg font-semibold">{ingredientCount}</div>
              </div>
              <div className="rounded-2xl border bg-muted/30 px-4 py-3">
                <div className="text-xs text-muted-foreground">Steps</div>
                <div className="mt-1 text-lg font-semibold">{stepCount}</div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[0.92fr_1.08fr]">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">Source Image</h3>
                <span className="text-xs text-muted-foreground">Keep this visible while editing</span>
              </div>
              <div className="rounded-3xl border bg-muted/20 p-4">
                <div className="overflow-hidden rounded-2xl border bg-background p-3">
                  <Image
                    src={`/api/image-preview?path=${encodeURIComponent(recipe.originalFile)}`}
                    alt="Original recipe"
                    width={1200}
                    height={1600}
                    unoptimized
                    className="h-auto max-h-[64vh] w-full rounded-xl object-contain"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-3xl border bg-background p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-sm">Recipe Details</h3>
                    <p className="mt-1 text-xs text-muted-foreground">Edit anything that looks off before saving.</p>
                  </div>
                  <Badge variant="outline" className="rounded-full px-3 py-1">
                    Unsaved Draft
                  </Badge>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">NAME</label>
                    <input
                      value={editedName}
                      onChange={(event) => setEditedName(event.target.value)}
                      className="mt-1 w-full rounded-xl border bg-background px-3 py-2.5 text-sm"
                      placeholder="Recipe name"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-muted-foreground">INGREDIENTS</label>
                      <span className="text-xs text-muted-foreground">{ingredientCount} lines</span>
                    </div>
                    <textarea
                      value={editedIngredients}
                      onChange={(event) => setEditedIngredients(event.target.value)}
                      className="mt-1 min-h-48 w-full rounded-xl border bg-background px-3 py-3 text-sm"
                      placeholder="One ingredient per line"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">Use one line per ingredient.</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-muted-foreground">INSTRUCTIONS</label>
                      <span className="text-xs text-muted-foreground">{stepCount} steps</span>
                    </div>
                    <textarea
                      value={editedSteps}
                      onChange={(event) => setEditedSteps(event.target.value)}
                      className="mt-1 min-h-64 w-full rounded-xl border bg-background px-3 py-3 text-sm"
                      placeholder="Separate each step with a blank line"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">Separate steps with a blank line.</p>
                  </div>
                </div>
              </div>

              {(() => {
                const warnings = recipe.processedData?.ocr_metadata?.warnings ?? [];

                if (warnings.length === 0) {
                  return null;
                }

                return (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-medium">OCR review notes</p>
                  <ul className="mt-2 space-y-1">
                    {warnings.map((warning: string, index: number) => (
                      <li key={index}>• {warning}</li>
                    ))}
                  </ul>
                </div>
                );
              })()}

              {recipe.processedData?.raw_text_preview && (
                <div className="rounded-2xl border bg-muted/20 p-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowRawText(!showRawText)}
                    className="flex items-center gap-2 text-xs"
                  >
                    {showRawText ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showRawText ? 'Hide' : 'Show'} OCR Preview
                  </Button>
                  {showRawText && (
                    <div className="mt-3 max-h-40 overflow-y-auto rounded-xl bg-background p-3 font-mono text-xs whitespace-pre-wrap">
                      {recipe.processedData.raw_text_preview}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </CardContent>
        <div className="border-t bg-background/95 px-6 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm text-muted-foreground">
              This recipe is not in your library until you click save.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={onClose}>
                Keep Editing Later
              </Button>
              <Button variant="destructive" onClick={handleReject}>
                Reject
              </Button>
              <Button onClick={handleApprove} className="rounded-xl px-5 flex items-center gap-2">
                <Save className="h-4 w-4" />
                Save Recipe
                {queueTotal && queuePosition && queuePosition < queueTotal ? (
                  <>
                    <ArrowRight className="h-4 w-4 opacity-70" />
                    Next
                  </>
                ) : null}
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
