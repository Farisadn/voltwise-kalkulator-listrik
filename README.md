# Voltwise

Kalkulator energi listrik rumah berbasis Flask. Daftar perangkat dan pengaturan disimpan di browser pengguna.

## Menjalankan lokal

```powershell
python -m pip install -r requirements.txt
python app.py
```

Buka `http://127.0.0.1:5000`.

## Deploy ke Render

Konfigurasi service ada di `render.yaml`. Render memasang dependensi dari `requirements.txt` dan menjalankan aplikasi dengan Gunicorn.
