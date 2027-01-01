import math

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/hitung", methods=["POST"])
def hitung():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Permintaan perhitungan tidak terbaca."}), 400

    devices = data.get("perangkat", [])
    try:
        tariff = float(data.get("tarif", 1444.70))
        days = int(data.get("hari", 30))
        if not isinstance(devices, list) or not math.isfinite(tariff) or tariff < 0 or not 1 <= days <= 31:
            raise ValueError

        total_watt = 0
        daily_kwh = 0
        details = []
        for item in devices:
            if not isinstance(item, dict):
                raise ValueError

            name = str(item.get("nama", "Perangkat")).strip()[:60]
            watt = float(item.get("watt", 0))
            quantity = int(item.get("jumlah", 1))
            hours = float(item.get("jam", 0))
            room = str(item.get("ruang", "Lainnya")).strip()[:40] or "Lainnya"
            if (
                not name
                or not math.isfinite(watt)
                or watt < 0
                or quantity < 1
                or not math.isfinite(hours)
                or not 0 <= hours <= 24
            ):
                raise ValueError

            device_watt = watt * quantity
            energy = device_watt * hours / 1000
            total_watt += device_watt
            daily_kwh += energy
            details.append({
                "nama": name,
                "ruang": room,
                "daya_total": round(device_watt, 2),
                "energi_hari": round(energy, 3),
                "energi_bulan": round(energy * days, 2)
            })

        monthly_kwh = daily_kwh * days
        estimated_cost = monthly_kwh * tariff
        return jsonify({
            "total_watt": round(total_watt, 2),
            "kwh_hari": round(daily_kwh, 3),
            "kwh_bulan": round(monthly_kwh, 2),
            "tarif": tariff,
            "biaya": round(estimated_cost),
            "rincian": details
        })
    except (TypeError, ValueError, OverflowError):
        return jsonify({
            "error": "Data tidak valid. Periksa tarif, periode, daya, jumlah, dan jam pemakaian."
        }), 400


if __name__ == "__main__":
    app.run(debug=True)

