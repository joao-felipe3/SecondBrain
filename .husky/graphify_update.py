"""Atualiza o grafo do Graphify em segundo plano, para o commit não esperar (ver .husky/post-commit).

Sem argumentos, dispara um processo separado e volta na hora. Esse processo atualiza o grafo; se
outro commit chegar enquanto ele trabalha, fica um pedido pendente e ele roda mais uma vez, para
nunca haver duas atualizações escrevendo o grafo juntas. O resultado fica em graphify-out/update.log.
"""

import os
import subprocess
import sys
import time

OUT_DIR = "graphify-out"
LOCK = os.path.join(OUT_DIR, ".update.lock")
PENDING = os.path.join(OUT_DIR, ".update.pending")
LOG = os.path.join(OUT_DIR, "update.log")
# uma trava mais velha que isto é de um processo que morreu no meio
STALE_SECONDS = 15 * 60


def acquire() -> bool:
    try:
        if time.time() - os.path.getmtime(LOCK) > STALE_SECONDS:
            os.remove(LOCK)
    except OSError:
        pass
    try:
        os.close(os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
        return True
    except FileExistsError:
        return False


def run_graphify() -> None:
    env = dict(os.environ, GRAPHIFY_NO_BACKUP="1")
    started = time.time()
    with open(LOG, "w", encoding="utf-8") as log:
        try:
            code = subprocess.call(
                [sys.executable, "-m", "graphify", "update", "."],
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=subprocess.STDOUT,
                env=env,
                creationflags=0x08000000 if os.name == "nt" else 0,  # sem janela no Windows
            )
        except OSError as error:
            log.write(f"{error}\n")
            code = 1
        log.write(f"\nfim: código {code} em {time.time() - started:.0f}s\n")


def worker(run=run_graphify) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    open(PENDING, "w").close()
    # quem não consegue a trava só deixa o pedido; o dono da trava o atende
    while os.path.exists(PENDING) and acquire():
        try:
            while os.path.exists(PENDING):
                os.remove(PENDING)
                run()
                if os.path.exists(LOCK):
                    os.utime(LOCK)
        finally:
            os.remove(LOCK)


def launch() -> None:
    """Inicia o worker desligado deste processo (no Git para Windows não há nohup)."""
    command = [sys.executable, os.path.abspath(__file__), "--worker"]
    options = dict(
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
    )
    if os.name != "nt":
        subprocess.Popen(command, start_new_session=True, **options)
        return
    flags = 0x08000000 | 0x00000200  # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
    try:
        # 0x01000000: sai do grupo de processos de quem chamou, se ele permitir
        subprocess.Popen(command, creationflags=flags | 0x01000000, **options)
    except OSError:
        subprocess.Popen(command, creationflags=flags, **options)


if __name__ == "__main__":
    worker() if "--worker" in sys.argv else launch()
