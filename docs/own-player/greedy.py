# 愛吃子：每個走法打個分數，挑最高分
# node tricrown.mjs match --game three-kingdoms -- python3 greedy.py
import json
import random
import sys


def score(move):
    return (
        (10 if "takes" in move else 0)  # 能吃就吃
        + move.get("turns", 0)          # 黑白棋：翻越多越好
        + move.get("nearer", 0)         # 跳棋：離目標越近越好
        + random.random()               # 一樣好就隨便挑
    )


for line in sys.stdin:
    turn = json.loads(line)
    if turn["type"] == "turn":
        print(max(turn["moves"], key=score)["id"], flush=True)
