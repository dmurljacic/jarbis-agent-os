import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { spawn } from "child_process";

type ProcessedRecipePayload = {
  name?: string;
  description?: string;
  ingredients?: string[];
  steps?: string[];
  source?: string;
  sourceUrl?: string;
  sourceFile?: string;
};

export async function POST(request: NextRequest) {
  try {
    const data = await request.formData();
    const files = data.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files uploaded' }, { status: 400 });
    }

    // Create temp directory for uploaded files
    const tempDir = join(process.cwd(), 'temp');
    await mkdir(tempDir, { recursive: true });

    const processedRecipes = [];

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        continue; // Skip non-image files
      }

      // Save file temporarily
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const tempPath = join(tempDir, `recipe_${Date.now()}_${file.name}`);
      await writeFile(tempPath, buffer);

      try {
        // Process with Python script
        const recipeData = await processRecipeImage(tempPath, file.name);

        if (recipeData) {
          processedRecipes.push(recipeData);
        }
      } catch (error) {
        console.error(`Error processing ${file.name}:`, error);
        // Keep the file for potential retry
        processedRecipes.push({
          id: `recipe_${Date.now()}`,
          name: file.name.replace(/\.[^/.]+$/, ''),
          originalFile: tempPath,
          error: (error as Error).message,
          status: 'error'
        });
      }
      // Don't clean up temp file here - keep for review
    }

    return NextResponse.json({
      success: true,
      recipes: processedRecipes,
      count: processedRecipes.length
    });

  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Failed to process upload' }, { status: 500 });
  }
}

async function processRecipeImage(filePath: string, originalName: string): Promise<{
  id: string;
  name: string;
  originalFile: string;
  processedData: ProcessedRecipePayload;
  status: "pending_review";
}> {
  return new Promise((resolve, reject) => {
    // Call the Python recipe_ingest.py script
    const pythonProcess = spawn('venv/bin/python3', [
      'scripts/recipe_ingest.py',
      '--image', filePath,
      '--name', originalName.replace(/\.[^/.]+$/, ''),
      '--no-save' // Don't save automatically, let API handle approval
    ], {
      cwd: join(process.cwd(), '..'), // Set working directory to project root
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    pythonProcess.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    pythonProcess.on('close', (code) => {
      if (code === 0) {
        try {
          // Parse the JSON output from the Python script
          const recipeData = JSON.parse(stdout.trim());

          resolve({
            id: `recipe_${Date.now()}`,
            name: originalName.replace(/\.[^/.]+$/, ''),
            originalFile: filePath,
            processedData: recipeData,
            status: 'pending_review'
          });
        } catch (parseError) {
          reject(new Error(`Failed to parse recipe data: ${(parseError as Error).message}`));
        }
      } else {
        reject(new Error(`Python script failed: ${stderr}`));
      }
    });

    pythonProcess.on('error', (error) => {
      reject(error);
    });
  });
}
