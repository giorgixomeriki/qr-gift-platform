"""QR STARR — Etsy unit-economics model (2026-12-03). Run: python3 unit_economics.py
Verified inputs (sources in ../PRICING_AND_UNIT_ECONOMICS.md) vs ASSUMPTIONS (marked A*)."""
import csv, os
FX = 2.5903            # NBG official USD/GEL, valid 2026-12-04 (published 2026-12-03)
LISTING = 0.20         # verified: $0.20 per listing / renewal after each sale
TXN = 0.065            # verified: 6.5% transaction fee
PROC_PCT, PROC_FIX = 0.065, 0.30   # verified: Georgia row, Etsy Payments Policy §9
CONV = 0.0             # A1: list in USD = Payoneer/payment-account currency -> no 2.5% conversion fee (confirm at onboarding)
TAX_UPLIFT = 0.05      # A2: avg tax Etsy collects on top (US sales tax / digital VAT); processing fee applies to gross incl. tax
OFFSITE_RATE, OFFSITE_SHARE = 0.15, 0.0  # verified 15% (<$10k/yr); A3: opted out at launch -> 0 attributed orders
PAYONEER_WD = 0.03     # A4: withdrawal to Georgian bank; Payoneer lists 1.2%-4%, Etsy says "typically up to 3%"
REFUND_RATE = 0.03     # A5: share of orders fully refunded
INFRA_VAR = 0.10       # A6: storage/bandwidth/email per order (USD)
MIN_PER_ORDER = 15     # A7: manual fulfillment minutes per order (see fulfillment doc)
PRICES = [4.99, 5.99, 6.99, 7.99, 9.99, 12.99, 14.99]
CACS = [0, 3, 6, 10]

def per_order(p):
    gross_charged = p * (1 + TAX_UPLIFT)
    fees = LISTING + TXN * p + PROC_PCT * gross_charged + PROC_FIX + CONV * p + OFFSITE_SHARE * OFFSITE_RATE * p
    net_to_payoneer = p - fees
    payoneer = PAYONEER_WD * net_to_payoneer
    # refund: buyer refunded p; Etsy recalculates %-fees on adjusted price (assume %-fees returned, listing + fixed kept)
    refund_loss = REFUND_RATE * (p - TXN * p - PROC_PCT * gross_charged)
    margin = net_to_payoneer - payoneer - refund_loss - INFRA_VAR
    return dict(price=p, etsy_fees=fees, fee_pct=fees / p, payoneer=payoneer, refund_loss=refund_loss,
                infra=INFRA_VAR, margin_before_cac=margin, margin_pct=margin / p, breakeven_cac=margin)

def fixed_monthly(orders, price):
    payoneer_annual = 29.95 / 12 if orders * price * 12 < 6000 else 0.0   # verified rule; fee waived >= $6,000/12 mo received
    infra = 0.0 if orders <= 50 else (25.0 + 7.0)  # A8: Supabase Pro + paid Node host once volume/media exceeds free tiers
    return payoneer_annual + infra

out = os.path.dirname(os.path.abspath(__file__))
rows = [per_order(p) for p in PRICES]
with open(f'{out}/unit_economics_per_order.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['price_usd','etsy_fees_usd','etsy_fee_pct','payoneer_usd','refund_loss_usd','infra_usd','margin_before_cac_usd','margin_pct','breakeven_cac_usd'] + [f'margin_cac_{c}' for c in CACS])
    for r in rows:
        w.writerow([f"{r['price']:.2f}", f"{r['etsy_fees']:.2f}", f"{r['fee_pct']*100:.1f}%", f"{r['payoneer']:.2f}", f"{r['refund_loss']:.2f}", f"{r['infra']:.2f}", f"{r['margin_before_cac']:.2f}", f"{r['margin_pct']*100:.1f}%", f"{r['breakeven_cac']:.2f}"] + [f"{r['margin_before_cac']-c:.2f}" for c in CACS])
VOL = [10, 50, 100, 300, 1000, 3000]
with open(f'{out}/sales_scenarios.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['price_usd','orders_per_month','cac_usd','revenue_usd','revenue_gel','contribution_usd','contribution_gel','fulfillment_hours'])
    for p in (9.99, 12.99, 14.99):
        r = per_order(p)
        for n in VOL:
            for cac in (0, 3, 6):
                rev = n * p; con = n * (r['margin_before_cac'] - cac) - fixed_monthly(n, p)
                w.writerow([p, n, cac, f"{rev:.2f}", f"{rev*FX:.2f}", f"{con:.2f}", f"{con*FX:.2f}", f"{n*MIN_PER_ORDER/60:.1f}"])
for r in rows: print(f"{r['price']:>6.2f}  fees {r['etsy_fees']:.2f} ({r['fee_pct']*100:.1f}%)  payoneer {r['payoneer']:.2f}  margin {r['margin_before_cac']:.2f} ({r['margin_pct']*100:.1f}%)")
