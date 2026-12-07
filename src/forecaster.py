"""Time-series feature engineering, backtesting, and recursive forecasting."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline


def _make_features(series: pd.Series) -> pd.DataFrame:
    df = pd.DataFrame({"y": series.values}, index=series.index)
    df["t"] = np.arange(len(df), dtype=float)
    week_of_year = df.index.isocalendar().week.astype(int).to_numpy()
    df["sin1"] = np.sin(2 * np.pi * week_of_year / 52.0)
    df["cos1"] = np.cos(2 * np.pi * week_of_year / 52.0)
    df["sin2"] = np.sin(4 * np.pi * week_of_year / 52.0)
    df["cos2"] = np.cos(4 * np.pi * week_of_year / 52.0)
    df["lag1"] = df["y"].shift(1)
    df["lag2"] = df["y"].shift(2)
    df["lag4"] = df["y"].shift(4)
    df["roll4"] = df["y"].shift(1).rolling(4).mean()
    return df.dropna()


def _forecast_series(weekly: pd.Series, horizon: int = 12) -> dict[str, Any]:
    feat_df = _make_features(weekly)
    feat_cols = ["t", "sin1", "cos1", "sin2", "cos2", "lag1", "lag2", "lag4", "roll4"]
    split = len(feat_df) - 20
    train_df = feat_df.iloc[:split]
    test_df = feat_df.iloc[split:]

    model = make_pipeline(StandardScaler(), Ridge(alpha=25.0))
    model.fit(train_df[feat_cols].to_numpy(), train_df["y"].to_numpy())
    test_pred = np.maximum(0.0, model.predict(test_df[feat_cols].to_numpy()))

    mae = float(mean_absolute_error(test_df["y"], test_pred))
    rmse = float(np.sqrt(mean_squared_error(test_df["y"], test_pred)))
    mape = float(np.mean(np.abs(test_df["y"] - test_pred) / np.maximum(test_df["y"], 1.0)) * 100.0)
    r2 = float(r2_score(test_df["y"], test_pred))
    resid_std = float(np.std(test_df["y"] - test_pred))

    # Refit on full history for 12-week recursive forecast
    model.fit(feat_df[feat_cols].to_numpy(), feat_df["y"].to_numpy())
    history = weekly.tolist()
    last_date = weekly.index[-1]
    t_start = len(weekly)

    future = []
    for step in range(1, horizon + 1):
        f_date = last_date + pd.Timedelta(weeks=step)
        woy = int(f_date.isocalendar().week)
        row = np.array(
            [
                [
                    t_start + step - 1,
                    np.sin(2 * np.pi * woy / 52.0),
                    np.cos(2 * np.pi * woy / 52.0),
                    np.sin(4 * np.pi * woy / 52.0),
                    np.cos(4 * np.pi * woy / 52.0),
                    history[-1],
                    history[-2],
                    history[-4],
                    float(np.mean(history[-4:])),
                ]
            ]
        )
        yhat = max(0.0, float(model.predict(row)[0]))
        history.append(yhat)
        future.append(
            {
                "date": f_date.strftime("%Y-%m-%d"),
                "forecast": round(yhat, 2),
                "low_95": round(max(0.0, yhat - 1.96 * resid_std), 2),
                "high_95": round(yhat + 1.96 * resid_std, 2),
            }
        )

    backtest = [
        {"date": idx.strftime("%Y-%m-%d"), "actual": round(float(act), 2), "predicted": round(float(pred), 2)}
        for idx, act, pred in zip(test_df.index, test_df["y"], test_pred)
    ]
    full_hist = [
        {"date": idx.strftime("%Y-%m-%d"), "sales": round(float(val), 2)}
        for idx, val in weekly.tail(60).items()
    ]

    return {
        "metrics": {"mae": round(mae, 1), "rmse": round(rmse, 1), "mape_pct": round(mape, 1), "r2": round(r2, 3)},
        "history": full_hist,
        "backtest": backtest,
        "forecast": future,
    }


def build_forecasts(project_root: Path) -> dict[str, Any]:
    raw_csv = project_root / "data" / "raw" / "sales" / "train.csv"
    proc_dir = project_root / "data" / "processed"
    proc_dir.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(raw_csv)
    df["Order Date"] = pd.to_datetime(df["Order Date"], dayfirst=True)
    df["Sales"] = pd.to_numeric(df["Sales"], errors="coerce").fillna(0.0)

    categories = ["All", "Furniture", "Office Supplies", "Technology"]
    series_results = {}
    for cat in categories:
        sub = df if cat == "All" else df[df["Category"] == cat]
        weekly = sub.set_index("Order Date")["Sales"].resample("W").sum().fillna(0.0)
        series_results[cat] = _forecast_series(weekly, horizon=12)

    # 3D Seasonal Surface: Month (1..12) x Year x Category
    df["Year"] = df["Order Date"].dt.year
    df["Month"] = df["Order Date"].dt.month
    monthly = df.groupby(["Year", "Month", "Category"])["Sales"].sum().reset_index()
    surface_3d = [
        {"year": int(r.Year), "month": int(r.Month), "category": str(r.Category), "sales": round(float(r.Sales), 2)}
        for r in monthly.itertuples(index=False)
    ]

    summary = {
        "total_orders": int(len(df)),
        "total_revenue": round(float(df["Sales"].sum()), 2),
        "date_min": df["Order Date"].min().strftime("%Y-%m-%d"),
        "date_max": df["Order Date"].max().strftime("%Y-%m-%d"),
        "categories": categories,
        "series": series_results,
        "surface_3d": surface_3d,
    }
    (proc_dir / "forecasts.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return {
        "total_orders": summary["total_orders"],
        "total_revenue": summary["total_revenue"],
        "all_metrics": series_results["All"]["metrics"],
    }


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    print(json.dumps(build_forecasts(root), indent=2))
