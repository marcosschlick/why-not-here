import sys
from pathlib import Path

SRC_DIR = Path(__file__).resolve().parent
ROOT_DIR = SRC_DIR.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from src.pipeline.batch import execute_batch
from src.pipeline.experiment_config import execute_experiment, load_experiment_file
from src.pipeline.generate_map import generate_map
from src.pipeline.run_isp import run_isp


def run_configuration(path: str, isp_model: str | None = None) -> bool:
    if Path(path).expanduser().is_dir():
        if isp_model is not None:
            raise ValueError("--isp-model applies only to configuration files.")
        return execute_batch(path)
    data = load_experiment_file(path)
    if isp_model is not None:
        if not isinstance(data, dict):
            raise TypeError("Configuration payload must be a JSON object dictionary.")
        data["ISP_MODEL"] = isp_model
    execute_experiment(data, verbose=True)
    return True


def _parse_cli_args(argv: list[str]) -> tuple[list[str], str | None]:
    positional: list[str] = []
    isp_model: str | None = None
    index = 0
    while index < len(argv):
        arg = argv[index].strip()
        if arg == "--isp-model":
            if index + 1 >= len(argv):
                raise ValueError("--isp-model requires a value: NORMAL or BRANDAO.")
            isp_model = argv[index + 1].strip().upper()
            index += 2
        elif arg.startswith("--isp-model="):
            isp_model = arg.split("=", 1)[1].strip().upper()
            index += 1
        elif arg.startswith("-"):
            raise ValueError(f"Unknown option: {arg}")
        else:
            positional.append(arg)
            index += 1
    if isp_model is not None and isp_model not in {"NORMAL", "BRANDAO"}:
        raise ValueError("ISP_MODEL must be one of: BRANDAO, NORMAL.")
    return positional, isp_model


def main():
    try:
        positional, isp_model = _parse_cli_args(sys.argv[1:])
    except ValueError as exc:
        print(f"Error: {exc}")
        return 1

    if positional:
        arg1 = positional[0]
        if arg1 == "run":
            if len(positional) < 2:
                print("Error: 'run' requires a configuration file or batch directory.")
                return 1
            return 0 if run_configuration(positional[1], isp_model=isp_model) else 1
        if arg1.endswith(".json") or Path(arg1).expanduser().exists():
            return 0 if run_configuration(arg1, isp_model=isp_model) else 1
        choice = arg1
    else:
        print("Select run mode:")
        print(" [1] Generate map")
        print(" [2] Run A* and ISP on existing map")
        print(" [3] Run experiment from configuration file")
        print(" [0] Exit")
        try:
            choice = input("Choice (1-3): ").strip()
        except (KeyboardInterrupt, EOFError):
            return

    if choice == "1":
        generate_map()
    elif choice == "2":
        run_isp()
    elif choice == "3":
        try:
            filepath = input("Configuration file or batch directory path: ").strip()
        except (KeyboardInterrupt, EOFError):
            return
        if not filepath:
            print("Error: Configuration file path cannot be empty.")
            return
        try:
            return 0 if run_configuration(filepath, isp_model=isp_model) else 1
        except (OSError, RuntimeError, TypeError, ValueError, KeyError) as exc:
            print(f"Error executing experiment: {exc}")
    elif choice in ("0", "q", "exit"):
        return
    else:
        print(f"Invalid option: '{choice}'. Use 1, 2, or 3.")


if __name__ == "__main__":
    sys.exit(main())
