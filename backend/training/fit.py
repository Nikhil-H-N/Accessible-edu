"""python -m training.fit consented.csv [--evaluate]"""

import sys, json
import pandas as pd
from scipy.optimize import minimize
from sklearn.model_selection import GroupShuffleSplit
from sklearn.metrics import log_loss, brier_score_loss, accuracy_score
from app.ml import update, DEFAULT, params
from app.db import Session, Param

df = (
    pd.read_csv(sys.argv[1])
    .dropna()
    .query("consent == True and correct in [0,1]")
    .sort_values("timestamp")
)
a, b = next(GroupShuffleSplit(n_splits=1, random_state=7).split(df, groups=df.student))


def predict(k, rows):
    memory = {}
    out = []
    for r in rows.itertuples():
        key = r.student, r.concept
        pred, memory[key] = update(memory.get(key, k[0]), r.correct, k)
        out.append(pred)
    return out


train, test = df.iloc[a], df.iloc[b]
k = params()
if "--evaluate" not in sys.argv:
    result = minimize(
        lambda x: log_loss(train.correct, predict(x, train), labels=[0, 1]),
        DEFAULT,
        bounds=[(0.01, 0.95), (0.01, 0.6), (0.01, 0.45), (0.01, 0.45)],
    )
    if not result.success:
        raise ValueError(result.message)
    k = result.x.tolist()
    open("parameters.json", "w").write(json.dumps(k))
    with Session.begin() as s:
        s.add(Param(info={"values": k}))
for name, p in [
    ("baseline", [train.correct.mean()] * len(test)),
    ("BKT", predict(k, test)),
]:
    print(
        name,
        accuracy_score(test.correct, [i >= 0.5 for i in p]),
        log_loss(test.correct, p, labels=[0, 1]),
        brier_score_loss(test.correct, p),
    )
