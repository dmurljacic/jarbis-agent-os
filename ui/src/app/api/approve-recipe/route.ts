import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import { createRecipe } from "@/lib/server/store";

export async function POST(request: NextRequest) {
  try {
    const { recipeId, action, recipeData } = await request.json();

    if (!recipeId || !action) {
      return NextResponse.json({ error: "Missing recipeId or action" }, { status: 400 });
    }

    if (action === "approve") {
      const created = await createRecipe({
        name: recipeData?.name || recipeData?.processedData?.name,
        description: recipeData?.description || "",
        ingredients: recipeData?.ingredients || recipeData?.processedData?.ingredients || [],
        steps: recipeData?.steps || recipeData?.processedData?.steps || [],
        tags: recipeData?.tags || [],
        source: recipeData?.source || recipeData?.processedData?.source || "image",
        sourceFile: recipeData?.originalFile || recipeData?.sourceFile || recipeData?.processedData?.sourceFile,
        sourceUrl: recipeData?.sourceUrl || recipeData?.processedData?.sourceUrl,
      });

      return NextResponse.json({ success: true, message: "Recipe approved and saved", recipe: created });
    }

    if (action === "reject") {
      return NextResponse.json({ success: true, message: "Recipe rejected" });
    } else {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Approval error:", error);
    return NextResponse.json({ error: "Failed to process approval" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { recipeId, filePath } = await request.json();

    if (filePath) {
      try {
        await unlink(filePath);
        console.log(`Cleaned up file: ${filePath}`);
      } catch (cleanupError) {
        console.error("Error cleaning up file:", cleanupError);
      }
    }

    return NextResponse.json({ success: true, message: "File cleaned up", recipeId });
  } catch (error) {
    console.error("Cleanup error:", error);
    return NextResponse.json({ error: "Failed to clean up" }, { status: 500 });
  }
}
