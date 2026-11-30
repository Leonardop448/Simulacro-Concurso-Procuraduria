import json
import time
import urllib.error
import urllib.request

API_URL = "https://varios-appprocuraduria.3akfbq.easypanel.host/api/v1/questions"
JSON_FILE = "lote_pgn_007_025.json"

HEADERS = {
    "Content-Type": "application/json",
    # Si tu endpoint requiere token o API key, descomenta y ajusta:
    # "Authorization": "Bearer TU_TOKEN",
    # "x-api-key": "TU_API_KEY",
}


def main():
    with open(JSON_FILE, "r", encoding="utf-8") as archivo:
        preguntas = json.load(archivo)

    if not isinstance(preguntas, list):
        print("El archivo JSON debe contener una lista de preguntas [...]")
        return

    exitos = 0
    fallos = 0

    for indice, pregunta in enumerate(preguntas, start=1):
        # Enviamos un solo objeto por petición, sin el campo 'type'
        payload = {clave: valor for clave, valor in pregunta.items() if clave != "type"}
        pregunta_id = payload.get("id", f"ITEM_{indice}")

        req = urllib.request.Request(
            API_URL,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers=HEADERS,
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                respuesta_texto = resp.read().decode("utf-8", errors="replace")
                print(f"[{indice:02d}/{len(preguntas)}] {pregunta_id} -> OK ({resp.status}): {respuesta_texto}")
                exitos += 1
        except urllib.error.HTTPError as err:
            cuerpo_error = err.read().decode("utf-8", errors="replace")
            print(f"[{indice:02d}/{len(preguntas)}] {pregunta_id} -> HTTP {err.code}: {cuerpo_error}")
            fallos += 1
        except Exception as exc:
            print(f"[{indice:02d}/{len(preguntas)}] {pregunta_id} -> ERROR: {exc}")
            fallos += 1

        time.sleep(0.15)

    print("-" * 50)
    print(f"Resumen: {exitos} guardadas, {fallos} con error.")


if __name__ == "__main__":
    main()