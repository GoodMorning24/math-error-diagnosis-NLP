[] 图片识别时 添加按钮 重置图片大小
[] 识别时可以选择大模型 



deep-seek
LLM_PROVIDER=deepseek
LLM_API_KEY=YOUR_API_KEY
LLM_BASE_URL=https://api.deepseek.com

豆包
YOUR_ACCESS_KEY_ID
AccessKeyID: YOUR_ACCESS_KEY_ID

SecretAccessKey: YOUR_SECRET_ACCESS_KEY
curl https://ark.cn-beijing.volces.com/api/v3/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d $'{
    "model": "doubao-seed-1-8-251228",
    "max_completion_tokens": 65535,
    "reasoning_effort": "medium",
    "messages": [
        {
            "content": [
                {
                    "image_url": {
                        "url": "https://ark-project.tos-cn-beijing.ivolces.com/images/view.jpeg"
                    },
                    "type": "image_url"
                },
                {
                    "text": "图片主要讲了什么?",
                    "type": "text"
                }
            ],
            "role": "user"
        }
    ]
}'





