import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const filePath = searchParams.get('path');

    if (!filePath) {
      return NextResponse.json({ error: 'No file path provided' }, { status: 400 });
    }

    // Security check - only allow access to temp directory files
    if (!filePath.includes('/temp/') && !filePath.includes('temp/')) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const fullPath = join(process.cwd(), filePath);

    const imageBuffer = await readFile(fullPath);

    // Determine content type based on file extension
    const ext = filePath.split('.').pop()?.toLowerCase();
    let contentType = 'image/jpeg';
    if (ext === 'png') contentType = 'image/png';
    else if (ext === 'gif') contentType = 'image/gif';
    else if (ext === 'webp') contentType = 'image/webp';

    return new NextResponse(imageBuffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });

  } catch (error) {
    console.error('Image preview error:', error);
    return NextResponse.json({ error: 'Failed to load image' }, { status: 500 });
  }
}