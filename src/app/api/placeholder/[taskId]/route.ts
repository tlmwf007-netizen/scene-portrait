import { NextRequest, NextResponse } from 'next/server';

// Generate a simple placeholder image for demo purposes
// In production this would be the actual generated image URL
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await params;

  // Generate an SVG placeholder that looks like a generated portrait
  const colors = [
    ['#e8d5c4', '#c4a882'], // warm beige
    ['#d4c5c4', '#a88c8c'], // muted rose
    ['#c4c8d5', '#8c8fa8'], // cool gray-blue
    ['#d5c4d0', '#a88c9e'], // muted lavender
    ['#c4d5cc', '#8ca896'], // sage green
  ];

  const hash = taskId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const [bg, fg] = colors[hash % colors.length];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="100%" stop-color="${fg}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="800" fill="url(#g)"/>
    <text x="300" y="380" text-anchor="middle" fill="white" font-size="18" font-family="system-ui,sans-serif" opacity="0.8">
      AI 出片
    </text>
    <text x="300" y="410" text-anchor="middle" fill="white" font-size="13" font-family="system-ui,sans-serif" opacity="0.6">
      写真生成中...
    </text>
    <rect x="180" y="450" width="240" height="4" rx="2" fill="white" opacity="0.2"/>
    <rect x="180" y="450" width="${60 + (hash % 180)}" height="4" rx="2" fill="white" opacity="0.5"/>
  </svg>`;

  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
