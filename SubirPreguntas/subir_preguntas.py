import json
import time
import urllib.error
import urllib.request
from pathlib import Path

API_URL = "https://varios-appprocuraduria.3akfbq.easypanel.host/api/v1/questions"
BASE_DIR = Path(__file__).resolve().parent

HEADERS = {
    "Content-Type": "application/json",
}

def enviar_pregunta(pregunta: dict) -> tuple[bool, str]:
    payload = {k: v for k, v in pregunta.items() if k != "type"}
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=HEADERS,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return True, f"OK ({resp.status}): {resp.read().decode('utf-8', errors='replace')}"
    except urllib.error.HTTPError as err:
        return False, f"HTTP {err.code}: {err.read().decode('utf-8', errors='replace')}"
    except Exception as exc:
        return False, f"ERROR: {exc}"

def main():
    archivos = sorted(BASE_DIR.glob("lote_pgn_*.json"))
    if not archivos:
        print("No se encontraron archivos lote_pgn_*.json en la carpeta.")
        return

    exitos = 0
    fallos = 0

    for archivo in archivos:
        print(f"\n=== Procesando {archivo.name} ===")
        with open(archivo, "r", encoding="utf-8") as f:
            preguntas = json.load(f)

        for q in preguntas:
            ok, msg = enviar_pregunta(q)
            print(f"  {q.get('id')} -> {msg}")
            if ok:
                exitos += 1
            else:
                fallos += 1
            time.sleep(0.1)

    print("-" * 50)
    print(f"Total final: {exitos} guardadas, {fallos} con error.")

if __name__ == "__main__":
    main()