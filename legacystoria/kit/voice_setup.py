"""Set up the performing voice from scratch (models and binaries are not in git). CPU only, no accounts.

    .venv/bin/python kit/voice_setup.py engine     ZONOS3-Mini GGUF files and zonos3-cli / spk-encoder-cli (~1.3 GB)
    .venv/bin/python kit/voice_setup.py design     llama.cpp and VoxCPM2, only to design new voices (~3.6 GB)
    .venv/bin/python kit/voice_setup.py refs       design and pick the reference voices (kit/voice_design.py)

Licences (checked 23 Dec 2026): ZONOS3-Mini weights Apache-2.0, zonos3.cpp MIT, VoxCPM2 Apache-2.0, llama.cpp MIT,
all public and ungated. Every voice is designed from a text description; no person's voice is cloned.
Build needs cmake and ninja (pip install cmake ninja) and g++."""
import hashlib
import os
import shutil
import subprocess
import sys
import tarfile
import urllib.request

from common import MODELS

VOICE = MODELS / "voice"
HF = "https://huggingface.co"
ZONOS_REPO, ZONOS_COMMIT = "https://github.com/Zyphra/ZONOS3-Mini.git", "77a3bafdeb2eb2b99d1c15d2bf3339b6062bfc74"
LLAMA_BUILD = "b13663"
FILES = {  # path under models/voice: (Hugging Face repo, file, sha256)
    "engine": {
        "zonos3/backbone-ptq.gguf": ("Zyphra/ZONOS3-Mini", "gguf/backbone-ptq.gguf", "66fceb6d73a8c30bde80249e4112bb308380ab7f3384fa11c8e4048115e4ceec"),
        "zonos3/zac-keep2.gguf": ("Zyphra/ZONOS3-Mini", "gguf/zac-keep2.gguf", "834e5b70b88294afc3c702a478487e0664dcc6b574c16fc6167d72444aabeafd"),
        "zonos3/spk-encoder.gguf": ("Zyphra/ZONOS3-Mini", "gguf/spk-encoder.gguf", "9539f340b70be246005403b9c254732e180e85e0b3c57fb1973f0d6bc6c59bdc"),
        "zonos3/steer.gguf": ("Zyphra/ZONOS3-Mini", "gguf/steer.gguf", "6e8e3f86e89a09801ce083b9286f43263ec696acfaff72e25aca537aa9efa90c"),
    },
    "design": {
        "voxcpm2/VoxCPM2-Q8_0.gguf": ("ggml-org/VoxCPM2-GGUF", "VoxCPM2-Q8_0.gguf", "b09cd3afab454f23922632fd474aa0d5d667e128e8bf36e81e77ec7e71fac64b"),
        "voxcpm2/mmproj-VoxCPM2-BF16.gguf": ("ggml-org/VoxCPM2-GGUF", "mmproj-VoxCPM2-BF16.gguf", "2d0be367461d11e12a8544487491936a8f1d61d70d5313bb25dd50a4693be2ee"),
    },
}


def fetch(path: str, repo: str, name: str, sha: str) -> None:
    out = VOICE / path
    if not out.exists():
        out.parent.mkdir(parents=True, exist_ok=True)
        print("downloading", path, flush=True)
        subprocess.run(["curl", "-sSL", "--retry", "5", "-C", "-", "-o", f"{out}.part", f"{HF}/{repo}/resolve/main/{name}"],
                       check=True)
        os.replace(f"{out}.part", out)
    h = hashlib.sha256()
    with open(out, "rb") as f:
        while block := f.read(1 << 20):
            h.update(block)
    if h.hexdigest() != sha:
        sys.exit(f"{path}: checksum differs from the checked file; delete it and look at {repo} before using it")


def patch_cmake(path) -> None:
    """zonos3.cpp's normaliser (Rust) takes very long to build here and has no Hindi rules: allow a pass-through."""
    text = path.read_text(encoding="utf-8")
    if "ZONOS3_TEXTNORM_STUB" in text:
        return
    start = "find_program(CARGO cargo"
    end = "target_link_libraries(zonos3-server-core PUBLIC zyphra-textnorm)"
    a, b = text.index(start), text.index(end)
    set_dir = "set(TEXTNORM_DIR ${CMAKE_CURRENT_SOURCE_DIR}/../../third_party/zyphra-textnorm)\n"
    stub = (set_dir + "if (ZONOS3_TEXTNORM_STUB)\n    add_library(zyphra-textnorm STATIC ${ZONOS3_TEXTNORM_STUB})\n"
            "    target_include_directories(zyphra-textnorm PUBLIC ${TEXTNORM_DIR}/include)\nelse()\n")
    path.write_text(text[:a] + stub + text[a:b] + "endif()\n" + text[b:], encoding="utf-8")


def engine() -> None:
    for path, spec in FILES["engine"].items():
        fetch(path, *spec)
    src = VOICE / "zonos3.cpp-src"
    if not src.exists():
        subprocess.run(["git", "clone", "-q", ZONOS_REPO, str(src)], check=True)
        subprocess.run(["git", "-C", str(src), "checkout", "-q", ZONOS_COMMIT], check=True)
        subprocess.run(["git", "-C", str(src), "submodule", "update", "--init", "--depth", "1", "-q",
                        "servers/ggml/ggml", "third_party/zyphra-textnorm"], check=True)
    ggml = src / "servers" / "ggml"
    patch_cmake(ggml / "CMakeLists.txt")
    cmake = shutil.which("cmake") or sys.exit("cmake not found: pip install cmake ninja")
    stub = str((MODELS.parent / "kit" / "voice_engine" / "textnorm_stub.c").resolve())
    subprocess.run([cmake, "-S", str(ggml), "-B", str(ggml / "build"), "-DCMAKE_BUILD_TYPE=Release",
                    f"-DZONOS3_TEXTNORM_STUB={stub}"], check=True)
    subprocess.run(["nice", "-n", "10", cmake, "--build", str(ggml / "build"), "-j", "6", "--target", "zonos3-cli",
                    "spk-encoder-cli"], check=True)


def design() -> None:
    llama = VOICE / "llama"
    if not (llama / f"llama-{LLAMA_BUILD}").exists():
        llama.mkdir(parents=True, exist_ok=True)
        url = f"https://github.com/ggml-org/llama.cpp/releases/download/{LLAMA_BUILD}/llama-{LLAMA_BUILD}-bin-ubuntu-x64.tar.gz"
        urllib.request.urlretrieve(url, llama / "llama.tar.gz")
        with tarfile.open(llama / "llama.tar.gz") as t:
            t.extractall(llama, filter="data")
        (llama / "llama.tar.gz").unlink()
    for path, spec in FILES["design"].items():
        fetch(path, *spec)


def refs() -> None:
    py = sys.executable
    kit = MODELS.parent / "kit"
    subprocess.run([py, str(kit / "voice_design.py"), "--seeds", "3"], check=True)
    subprocess.run([py, str(kit / "voice_design.py"), "--pick", "betaal=3,vikram=3,veer=3,kahani=3,chatur=3,raja=3"],
                   check=True)


if __name__ == "__main__":
    steps = {"engine": engine, "design": design, "refs": refs}
    if len(sys.argv) != 2 or sys.argv[1] not in steps:
        sys.exit(__doc__)
    steps[sys.argv[1]]()
