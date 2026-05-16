const axios = require('axios');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// ==========================================
// CONFIGURATION AREA
// ==========================================
// Automatically loaded from backend/.env
const API_KEY = process.env.EDUTUTOR_API_KEY;
const WORKSPACE_ID = process.env.BAILIAN_WORKSPACE_ID;
const BASE_URL = process.env.EDUTUTOR_API_URL || 'https://edututor.cn-hangzhou.aliyuncs.com';

// Image to test (you can also set this in .env or pass as argument)
const TEST_IMAGE_URL = process.env.TEST_IMAGE_URL || "https://zhaokao-exam.oss-cn-hangzhou.aliyuncs.com/test/test1-1.jpg"; 
// ==========================================
class EduTutorSample {
  /**
   * Test Paper Cutting Interface
   */
  static async cut(imageUrl) {
    console.log(`--- Starting Cut (Standard) ---`);
    console.log(`URL: ${BASE_URL}/cut_questions`);
    
    try {
      const response = await axios.post(
        `${BASE_URL}/cut_questions`,
        {
          image: imageUrl,
          parameters: {
            struct: true,
            extract_images: true,
          },
          workspace_id: WORKSPACE_ID,
        },
        {
          headers: {
            'Authorization': `Bearer ${API_KEY}`,
            'Content-Type': 'application/json',
          },
          timeout: 60000,
        }
      );

      console.log('Response Body:');
      console.log(JSON.stringify(response.data, null, 2));
      return response.data;

    } catch (error) {
      console.error('Cut Error:');
      if (error.response) {
        console.error(`Status: ${error.response.status}`);
        console.error('Data:', JSON.stringify(error.response.data, null, 2));
      } else {
        console.error(error.message);
      }
    }
  }

  /**
   * Answer SSE Interface (Mocking SSE handling)
   */
  static async answer(imageUrl) {
    console.log(`
--- Starting Answer (SSE) ---`);
    console.log(`URL: ${BASE_URL}/answer_sse`);

    try {
      const response = await axios.post(
        `${BASE_URL}/answer_sse`,
        {
          messages: [
            {
              content: [
                { image: imageUrl },
                { type: 'text', text: '回答这个问题' }
              ],
              role: 'user'
            }
          ],
          parameters: {
            grade: 0,
            stage: 'other',
            subject: 'other',
          },
          workspace_id: WORKSPACE_ID,
        },
        {
          headers: {
            'Authorization': `Bearer ${API_KEY}`,
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
          },
          responseType: 'stream',
        }
      );

      console.log('Streaming Answer Response:');
      response.data.on('data', (chunk) => {
        process.stdout.write(chunk.toString());
      });

      return new Promise((resolve) => {
        response.data.on('end', () => {
          console.log('\n--- Answer End ---');
          resolve();
        });
      });

    } catch (error) {
      console.error('Answer Error:');
      if (error.response) {
        console.error(`Status: ${error.response.status}`);
        // Note: error.response.data is a stream here
      } else {
        console.error(error.message);
      }
    }
  }
}

// ========================================== 
// MAIN EXECUTION
// ========================================== 
(async function main() {
  if (API_KEY === 'YOUR_EDUTUTOR_API_KEY' || WORKSPACE_ID === 'YOUR_WORKSPACE_ID') {
    console.warn('WARNING: Credentials are not set. Please update the CONFIGURATION AREA in the script.');
  }

  if (TEST_IMAGE_URL === 'https://xxx/tmp.png') {
    console.warn('WARNING: TEST_IMAGE_URL is a placeholder.');
  }

  console.log(`Processing Image: ${TEST_IMAGE_URL}
`);

  // Run Cut
  await EduTutorSample.cut(TEST_IMAGE_URL);

  // Run Answer
  // await EduTutorSample.answer(TEST_IMAGE_URL);

})().catch(err => {
  console.error('Main Error:', err);
});