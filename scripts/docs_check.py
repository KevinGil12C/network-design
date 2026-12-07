import argparse
import re
import sys
import unicodedata
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
LINK_RE = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$")
SKIP_PREFIXES = ("http://", "https://", "mailto:", "tel:", "data:", "//")


def relative_name(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return path.as_posix()


def without_fences(text: str) -> str:
    lines = []
    marker = None
    for line in text.splitlines():
        stripped = line.lstrip()
        fence = stripped[:3] if stripped.startswith(("```", "~~~")) else None
        if fence:
            if marker is None:
                marker = fence
            elif fence == marker:
                marker = None
            lines.append("")
            continue
        lines.append("" if marker else line)
    return "\n".join(lines)


def slugify(text: str) -> str:
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"`+", "", text).strip().lower()
    chars = []
    for char in text:
        if char.isspace():
            chars.append("-")
        elif char.isalnum() or char in "-_":
            chars.append(char)
        elif unicodedata.category(char).startswith("M"):
            chars.append(char)
    return "".join(chars).strip("-")


def anchors_in(text: str) -> set[str]:
    anchors = set()
    counts: dict[str, int] = {}
    for line in without_fences(text).splitlines():
        match = HEADING_RE.match(line)
        if not match:
            continue
        base = slugify(match.group(1))
        if not base:
            continue
        index = counts.get(base, 0)
        counts[base] = index + 1
        anchors.add(base if index == 0 else f"{base}-{index}")
    return anchors


def link_destination(raw: str) -> str:
    value = raw.strip()
    if value.startswith("<") and value.endswith(">"):
        value = value[1:-1]
    else:
        value = value.split()[0] if value else ""
    return unquote(value)


def check_links(
    path: Path,
    anchors_by_path: dict[Path, set[str]],
    errors: list[str],
) -> tuple[int, int]:
    text = path.read_text(encoding="utf-8")
    file_links = 0
    anchor_links = 0
    for raw in LINK_RE.findall(without_fences(text)):
        destination = link_destination(raw)
        if not destination or destination.startswith(SKIP_PREFIXES):
            continue
        target_part, separator, fragment = destination.partition("#")
        target = (path.parent / target_part).resolve() if target_part else path.resolve()
        if target_part:
            file_links += 1
            if not target.exists():
                errors.append(f"{relative_name(path)}: no existe '{target_part}'")
        if separator and fragment:
            anchor_links += 1
            anchors = anchors_by_path.get(target)
            if anchors is not None and fragment not in anchors:
                errors.append(
                    f"{relative_name(path)}: el ancla '#{fragment}' no existe en "
                    f"{relative_name(target)}"
                )
    return file_links, anchor_links


def check_counts(paths: list[Path], args: argparse.Namespace, errors: list[str]) -> None:
    expected = {
        "tests": args.tests,
        "archivos": args.files,
        "python": args.python,
    }
    for path in paths:
        text = path.read_text(encoding="utf-8")
        for label, value in expected.items():
            if not re.search(rf"(?<!\d){value}(?!\d)", text):
                errors.append(f"{relative_name(path)}: falta el numero de {label} ({value})")


def main() -> int:
    parser = argparse.ArgumentParser(description="Valida enlaces, anclas y conteos de documentacion")
    parser.add_argument("--tests", type=int)
    parser.add_argument("--files", type=int)
    parser.add_argument("--python", type=int)
    args = parser.parse_args()

    count_args = [args.tests, args.files, args.python]
    if any(value is not None for value in count_args) and not all(
        value is not None for value in count_args
    ):
        print("[ERROR] --tests, --files y --python deben pasarse juntos o no pasarse ninguno")
        return 1

    paths = [ROOT / "README.md", *sorted((ROOT / "docs").glob("*.md"))]
    errors: list[str] = []
    anchors_by_path: dict[Path, set[str]] = {}
    for path in paths:
        if not path.is_file():
            errors.append(f"{relative_name(path)}: archivo no encontrado")
            continue
        anchors_by_path[path.resolve()] = anchors_in(path.read_text(encoding="utf-8"))

    total_files = 0
    total_anchors = 0
    for path in paths:
        if path.resolve() not in anchors_by_path:
            continue
        files, anchors = check_links(path, anchors_by_path, errors)
        total_files += files
        total_anchors += anchors
        print(f"[OK] {relative_name(path)}: {files} enlaces y {anchors} anclas revisados")

    if args.tests is not None:
        count_paths = [
            path
            for path in (
                ROOT / "README.md",
                ROOT / "docs" / "EMULACION_REAL.md",
                ROOT / "docs" / "FASES_0_4.md",
            )
            if path.is_file()
        ]
        check_counts(count_paths, args, errors)
        print(
            f"[OK] Conteos exigidos: {args.tests} tests, {args.files} archivos, "
            f"{args.python} pruebas Python"
        )

    if errors:
        print(f"[ERROR] {len(errors)} problema(s) encontrado(s):")
        for error in errors:
            print(f"  - {error}")
        return 1

    print(
        f"[OK] Validacion completada: {len(paths)} documentos, "
        f"{total_files} enlaces locales, {total_anchors} anclas."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
