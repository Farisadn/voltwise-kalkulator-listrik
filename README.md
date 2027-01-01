# Voltwise

Kalkulator listrik rumah yang bisa dipublikasikan sebagai situs statis. Perhitungan berjalan di browser, sedangkan daftar perangkat disimpan di browser pengguna.

## Menjalankan lokal

Buka `index.html` langsung, atau jalankan Flask:

```powershell
python -m pip install -r requirements.txt
python app.py
```

## GitHub Pages

Gunakan `index.html` di root repositori dan folder `static/` untuk aset. Di GitHub, buka **Settings → Pages**, pilih **Deploy from a branch**, lalu pilih branch `main` dan folder `/ (root)`.
