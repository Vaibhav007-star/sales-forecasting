# Sales Forecasting

> Roadmap #29 (Intermediate, Priority 4/5) — Multi-category time-series forecasting over **9,800 real Superstore orders** from Kaggle (`rohitsahoo/sales-forecasting`), featuring Fourier + lag GradientBoosting backtesting, 95% prediction intervals, and a **Three.js 3D Seasonal Demand Surface**.

## Quickstart
```bash
pip install -r requirements.txt
python scripts/fetch_data.py
python -m src.forecaster
uvicorn app:app --host 127.0.0.1 --port 8010
```

## Run Tests
```bash
python -m pytest -v
```
