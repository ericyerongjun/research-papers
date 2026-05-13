import json
import os
import asyncio
from typing import Optional
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()

TOPICS = [
    "Agent Memory", "Self-Evolving Agent", "RAG", "Multi-Agent Systems",
    "Transformers", "Diffusion Models", "Mamba / SSM", "KV Cache", "Model Acceleration",
    "Graph Neural Networks", "Reinforcement Learning", "LLM Fine-Tuning",
    "Convex Optimization", "High-Dimensional Statistics", "Probability Theory",
    "Linear Algebra", "Real Analysis", "Functional Analysis",
    "Mathematical Models", "Numerical Methods",
    "Computer Vision", "NLP", "Multimodal",
]

KEYWORD_MAP = [
    (["memory", "memgpt", "mem0"], "Agent Memory"),
    (["diffusion"], "Diffusion Models"),
    (["mamba", "state space", "ssm"], "Mamba / SSM"),
    (["kv cache", "key-value cache", "key value cache"], "KV Cache"),
    (["convex"], "Convex Optimization"),
    (["graph neural", "gnn"], "Graph Neural Networks"),
    (["transformer", "attention mechanism", "self-attention"], "Transformers"),
    (["reinforcement learning", " rl ", "rlhf", "policy gradient"], "Reinforcement Learning"),
    (["statistics", "high-dimensional", "high dimensional"], "High-Dimensional Statistics"),
    (["lora", "fine-tuning", "fine tuning", "finetuning", "instruction tuning"], "LLM Fine-Tuning"),
    (["retrieval augmented", "retrieval-augmented", "rag"], "RAG"),
    (["multi-agent", "multi agent", "multiagent"], "Multi-Agent Systems"),
    (["computer vision", "image recognition", "object detection", "segmentation"], "Computer Vision"),
    (["natural language", "nlp", "text classification", "sentiment"], "NLP"),
    (["multimodal", "vision language", "vision-language"], "Multimodal"),
    (["model compression", "quantization", "pruning", "distillation"], "Model Acceleration"),
]


def keyword_fallback(title: str, abstract: str) -> list[str]:
    text = (title + " " + abstract).lower()
    found = []
    for keywords, topic in KEYWORD_MAP:
        if any(kw in text for kw in keywords):
            if topic not in found:
                found.append(topic)
    return found[:5] if found else ["NLP"]


async def categorize_paper(title: str, abstract: str, timeout: float = 15.0) -> list[str]:
    api_key = os.getenv("DEEPSEEK_API_KEY", "")
    if not api_key or api_key == "your_key_here":
        return keyword_fallback(title, abstract)

    client = AsyncOpenAI(
        api_key=api_key,
        base_url="https://api.deepseek.com",
    )

    topics_str = ", ".join(TOPICS)
    user_prompt = f"""Given the title and abstract below, return a JSON array of the most relevant topics from this list:
[{topics_str}]

Select 1–5 topics. Only return a JSON array like ["Topic A", "Topic B"]. Nothing else.

Title: {title}
Abstract: {abstract}"""

    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {
                        "role": "system",
                        "content": "You are a research paper classifier. Return only a JSON array, no explanation, no markdown.",
                    },
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.1,
                max_tokens=200,
            ),
            timeout=timeout,
        )

        content = response.choices[0].message.content.strip()
        content = content.strip("`").strip()
        if content.startswith("json"):
            content = content[4:].strip()

        topics = json.loads(content)
        valid = [t for t in topics if t in TOPICS]
        if not valid:
            return keyword_fallback(title, abstract)
        return valid[:5]

    except Exception:
        return keyword_fallback(title, abstract)
