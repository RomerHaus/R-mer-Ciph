const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const sizes = [16, 32, 64, 128, 256, 512, 1024];
const inputSvg = path.join(__dirname, 'dist/icons/icon.svg');
const outputDir = path.join(__dirname, 'dist/icons');

// Ensure output directory exists
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

async function generateIcons() {
  for (const size of sizes) {
    const outputPath = path.join(outputDir, `icon-${size}.png`);
    
    try {
      await sharp(inputSvg)
        .resize(size, size)
        .png()
        .toFile(outputPath);
      
      console.log(`Generated ${size}x${size} icon`);
    } catch (error) {
      console.error(`Error generating ${size}x${size} icon:`, error);
    }
  }
  
  // Create favicon.ico (16x16)
  const faviconPath = path.join(__dirname, 'public/favicon.ico');
  try {
    await sharp(inputSvg)
      .resize(16, 16)
      .png()
      .toFile(faviconPath);
    console.log('Generated favicon.ico');
  } catch (error) {
    console.error('Error generating favicon:', error);
  }
}

generateIcons();
