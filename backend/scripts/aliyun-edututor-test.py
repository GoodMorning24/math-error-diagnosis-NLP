# -*- coding: utf-8 -*-
import os
import sys
import json
import traceback

# 1. Load .env file explicitly before anything else
try:
    from dotenv import load_dotenv
    # Determine the absolute path to the .env file
    # If this script is in backend/scripts/, the .env is in backend/
    current_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(current_dir) # Go up one level to backend/
    dotenv_path = os.path.join(project_root, '.env')
    
    if os.path.exists(dotenv_path):
        print(f"Loading .env from: {dotenv_path}")
        load_dotenv(dotenv_path)
    else:
        print(f"Warning: .env file not found at {dotenv_path}")
except ImportError:
    print("Warning: python-dotenv not installed. Run: pip install python-dotenv")

from alibabacloud_edututor20250707.client import Client as edututor20250707_client
from alibabacloud_tea_openapi import models as open_api_models
from alibabacloud_edututor20250707 import models as edututor20250707_models
from alibabacloud_tea_util import models as util_models

# 2. Get Configuration
# Prioritize specific EDUTUTOR keys, fallback to generic ALIBABA_CLOUD keys
ACCESS_KEY_ID = os.getenv("ALI_ACCESS_KEY_ID") or os.getenv("ALIBABA_CLOUD_ACCESS_KEY_ID")
ACCESS_KEY_SECRET = os.getenv("ALI_ACCESS_KEY_SECRET") or os.getenv("ALIBABA_CLOUD_ACCESS_KEY_SECRET")
WORKSPACE_ID = os.getenv("BAILIAN_WORKSPACE_ID")
TEST_IMAGE_URL = os.getenv("TEST_IMAGE_URL") or "https://img.alicdn.com/tfs/TB1.Z.8b.T1gK0jSZFhXXaAtVXa-1016-1033.png" # Default sample image

# Debug: Print masked credentials to verify loading
if ACCESS_KEY_ID:
    print(f"Loaded Access Key ID: {ACCESS_KEY_ID[:4]}******{ACCESS_KEY_ID[-4:] if len(ACCESS_KEY_ID) > 8 else ''}")
else:
    print("ERROR: No Access Key ID found in environment variables.")

class EduTutorSample:
    workspace_id = WORKSPACE_ID
    
    @staticmethod
    def create_client() -> edututor20250707_client:
        """
        Initialize Client explicitly with AccessKey/Secret to avoid ECS Metadata timeout
        """
        if not ACCESS_KEY_ID or not ACCESS_KEY_SECRET:
            print("ERROR: Missing AccessKeyID or AccessKeySecret in .env file.")
            print("Please ensure EDUTUTOR_API_KEY/SECRET or ALIBABA_CLOUD_ACCESS_KEY_ID/SECRET are set.")
            sys.exit(1)

        config = open_api_models.Config(
            access_key_id=ACCESS_KEY_ID,
            access_key_secret=ACCESS_KEY_SECRET
        )
        config.endpoint = 'edututor.cn-hangzhou.aliyuncs.com'
        return edututor20250707_client(config)

    @staticmethod
    def cut(image: str) -> None:
        print(f"\n--- Starting Cut Questions (Sync) for {image} ---")
        try:
            client = EduTutorSample.create_client()
            params = edututor20250707_models.CutQuestionsRequestParameters(
                struct=True,
                extract_images=True,
            )
            cut_request = edututor20250707_models.CutQuestionsRequest(
                image=image,
                parameters=params,
                workspace_id=EduTutorSample.workspace_id
            )
            runtime = util_models.RuntimeOptions(read_timeout=60000) # 60s timeout
            headers = {}
            
            print("Sending request...")
            response = client.cut_questions_with_options(cut_request, headers, runtime)
            
            # Print simplified result
            print("\nResponse Success!")
            if response.body and response.body.data:
                print(f"Original Image: {response.body.data.original_image_url}")
                if response.body.data.questions:
                    print(f"Found {len(response.body.data.questions)} questions.")
                    for i, q in enumerate(response.body.data.questions):
                        # Handle potential None values safely
                        content = q.ocr_data.content if q.ocr_data and q.ocr_data.content else "[No Content]"
                        print(f"  Q{i+1}: {content[:50].replace(chr(10), ' ')}...")
            else:
                print(response.body)
            
        except Exception as e:
            print("\n!!! Error Occurred !!!")
            traceback.print_exc()

if __name__ == '__main__':
    if not WORKSPACE_ID:
        print("Error: BAILIAN_WORKSPACE_ID is missing in .env")
        sys.exit(1)
        
    EduTutorSample.cut(image=TEST_IMAGE_URL)