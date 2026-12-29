"""Optional query hints. These are visible in the exported search text."""

import re


CJK = re.compile(r"[\u3400-\u9fff]")
# Search vocabulary, also displayed verbatim in the UI. No text is generated for the answer.
LEXICON = {
    "闭卷": "closed-book",
    "开卷": "open-book",
    "准确率": "accuracy",
    "正确率": "accuracy",
    "答对": "accuracy",
    "检索": "retrieval",
    "召回": "recall",
    "精确率": "precision",
    "文档": "documents",
    "上下文": "context",
    "中间": "middle",
    "位置": "position",
    "基线": "baseline",
    "图表": "figure table",
    "消融": "ablation",
    "条件": "conditions",
    "微调": "fine-tuning",
    "训练集": "training set",
    "验证集": "validation set",
    "测试集": "test set",
    "模型": "model",
    "参数量": "parameters",
    "延迟": "latency",
    "消耗": "cost",
    "引用": "citation",
    "证据": "evidence",
    "数据集": "dataset",
    "问答": "question answering",
    "显著": "significant",
    "均值": "mean",
    "平均值": "mean",
    "实验": "experiment",
    "样本量": "sample size",
    "比较": "comparison",
    "限制": "limitations",
    "误差": "error",
    "置信区间": "confidence interval",
    "相关信息": "relevant information",
    "翻译": "translation",
    "相关性": "correlation",
    "多语言": "multilingual",
    "性能": "performance",
    "表现": "performance",
    "图像": "image",
    "图注": "caption",
    "表格": "table",
    "成本": "cost",
    "问句": "question",
    "冷缓存": "cold cache",
    "热缓存": "warm cache",
    "样本": "sample",
    "成功率": "success rate",
    "评估": "evaluation",
    "学习率": "learning rate",
    "答案": "answer",
    "读者": "reader",
}


def hints(q):
    x = [en for cn, en in LEXICON.items() if cn in q]
    x.extend(
        ("table" if m[1] == "表" else "figure") + " " + m[2]
        for m in re.finditer(r"([图表])\s*(\d+)", q)
    )
    return list(dict.fromkeys(x))


def expand(q):
    additions = [x for x in hints(q) if x.lower() not in q.lower()]
    return " ".join([q] + additions), " ".join(additions)
