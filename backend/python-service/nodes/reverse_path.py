import json
import re
from services.llm import LLMService

REVERSE_PATH_SYSTEM_PROMPT = """你是一位高中数学教师，负责反推学生选择错误选项的推理路径。

给定题目、正确答案、正确解题步骤和学生选择的错误选项，请你反推学生可能的错误推理路径。

输出要求：
1. 解析正确解题步骤，提取关键步骤序列
2. 生成1-3条候选错误路径，每条包含：
   - steps: 从第一步到出错的完整步骤列表（简洁描述每步做了什么）
   - first_divergence_step_index: 从第几步开始出错（0-indexed）
   - divergence_operation_type: 出错步骤的操作类型，必须是以下之一：
     C1(代数变形), C2(数值计算), C3(方程求解), C4(等价转化),
     C5(逻辑分支), C6(函数性质), C7(选项排除)
   - plausibility_score: 这条路径的合理性得分(0-1)
3. 错误路径必须能合理解释"为什么学生会选到这个错误选项"
4. 按plausibility降序排列

严格输出JSON格式。"""


def _build_reverse_path_user_prompt(state: dict) -> str:
    options_text = "\n".join(
        f"{opt['label']}. {opt['content']}" for opt in state["options"]
    )
    return f"""题目：
{state["question_stem"]}

选项：
{options_text}

正确答案：{state["correct_answer"]}
正确解题步骤：
{state["reasoning_text"]}

学生选择：{state["student_choice"]}

请反推学生选择 {state["student_choice"]} 的错误推理路径。"""


def parse_reverse_path_response(text: str) -> dict:
    """Extract JSON paths from LLM response."""
    import logging
    logger = logging.getLogger(__name__)
    json_match = re.search(r"\{[\s\S]*\}", text)
    if json_match:
        try:
            data = json.loads(json_match.group(0))
            if "paths" in data:
                return {"paths": data["paths"]}
            elif "error_paths" in data:
                return {"paths": data["error_paths"]}
            else:
                logger.warning(f"JSON parsed but no 'paths' key. Keys: {list(data.keys())}")
                logger.warning(f"Raw response (first 500 chars): {text[:500]}")
        except json.JSONDecodeError:
            logger.warning(f"JSON decode failed. Raw response (first 500 chars): {text[:500]}")
    else:
        logger.warning(f"No JSON found in response. Raw (first 500 chars): {text[:500]}")
    return {"paths": []}


async def call_reverse_path_llm(state: dict, llm_service: LLMService) -> dict:
    """Call LLM to reverse-engineer error path. Returns dict with 'paths' key."""
    reasoning = state.get("reasoning_text", "")
    if not reasoning:
        return {"paths": [], "error": "reasoning_text is None or empty"}

    user_prompt = _build_reverse_path_user_prompt(state)
    try:
        response = await llm_service.chat_completion(
            system_prompt=REVERSE_PATH_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_format={"type": "json_object"},
            temperature=0.1,
        )
        return parse_reverse_path_response(response)
    except Exception as e:
        return {"paths": [], "error": str(e)}
