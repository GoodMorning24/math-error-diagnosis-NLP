const tencentcloud = require("tencentcloud-sdk-nodejs");
const OcrClient = tencentcloud.ocr.v20181119.Client;
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

// Configuration
const SECRET_ID = process.env.TENCENT_SECRET_ID;
const SECRET_KEY = process.env.TENCENT_SECRET_KEY;
const REGION = "ap-guangzhou"; // Default region, can be changed

if (!SECRET_ID || !SECRET_KEY) {
  console.error("Error: TENCENT_SECRET_ID and TENCENT_SECRET_KEY must be set in .env file.");
  process.exit(1);
}

// Client Config
const clientConfig = {
  credential: {
    secretId: SECRET_ID,
    secretKey: SECRET_KEY,
  },
  region: REGION,
  profile: {
    httpProfile: {
      endpoint: "ocr.tencentcloudapi.com",
    },
  },
};

const client = new OcrClient(clientConfig);

async function splitPaper(imagePath) {
  try {
    console.log(`Processing image: ${imagePath}`);
    const imageBuffer = fs.readFileSync(imagePath);
    const imageBase64 = imageBuffer.toString("base64");

    const params = {
      ImageBase64: imageBase64,
    };

    console.log("Calling Tencent Cloud QuestionSplitOCR API...");
    const response = await client.QuestionSplitOCR(params);
    console.log("API Response received.");

    // Create output directory
    const fileName = path.basename(imagePath, path.extname(imagePath));
    const outputDir = path.join(__dirname, "output", fileName);
    const imagesDir = path.join(outputDir, "images");

    if (!fs.existsSync(imagesDir)) {
      fs.mkdirSync(imagesDir, { recursive: true });
    }

    const questionBlocks = response.QuestionBlockInfos || [];
    let mdContent = `# Exam Paper Split: ${fileName}\n\n`;

    console.log(`Found ${questionBlocks.length} questions.`);

    // Load image with sharp once
    const originalImage = sharp(imageBuffer);
    const metadata = await originalImage.metadata();

    for (let i = 0; i < questionBlocks.length; i++) {
      const block = questionBlocks[i];
      const index = i + 1;
      const questionImageName = `q_${index}.jpg`;
      const questionImagePath = path.join(imagesDir, questionImageName);

      // Coordinates: LeftTop, RightBottom
      // Ensure coordinates are within bounds
      const left = Math.max(0, block.QuestionBbox.X);
      const top = Math.max(0, block.QuestionBbox.Y);
      const width = Math.min(metadata.width - left, block.QuestionBbox.Width);
      const height = Math.min(metadata.height - top, block.QuestionBbox.Height);

      if (width <= 0 || height <= 0) {
        console.warn(`Skipping Question ${index} due to invalid dimensions.`);
        continue;
      }

      await originalImage
        .extract({ left, top, width, height })
        .toFile(questionImagePath);

            console.log(`Saved image: ${questionImageName}`);
      
            mdContent += `## Question ${index}\n\n`;
            mdContent += `![Question ${index}](./images/${questionImageName})\n\n`;
            
            // Try to find text content
            // The field name might be "Text" or something similar based on documentation
            if (block.Text) {
                mdContent += `**Text:**\n${block.Text}\n\n`;
            } else if (block.Content) {
                mdContent += `**Content:**\n${block.Content}\n\n`;
            }
            
            // Dump full object for debug (optional, maybe commented out or small)
            // mdContent += `<!-- Debug: ${JSON.stringify(block)} -->\n\n`;      
    }

    const mdPath = path.join(outputDir, "result.md");
    fs.writeFileSync(mdPath, mdContent);
    console.log(`Markdown saved to: ${mdPath}`);
    
    // Also save the raw response for debugging
    fs.writeFileSync(path.join(outputDir, "response.json"), JSON.stringify(response, null, 2));

  } catch (error) {
    console.error("Error splitting paper:", error);
  }
}

// CLI usage
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log("Usage: node tencent-paper-split.js <path-to-image>");
  // Use a default test image if available? 
  // No, just exit.
} else {
  splitPaper(args[0]);
}
