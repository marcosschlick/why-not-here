import time

from src import config
from src.grid.grid import Grid
from src.incremental.explanation import presentation_text
from src.map.generator import generate_map as create_map
from src.pipeline.storage import get_output_directory
from src.visual.plotter import render_tactical_map

from .artifact_names import MAP_DATA_FILENAME, MAP_DIRECTORY_NAME, MAP_IMAGE_FILENAME
from .utils import get_project_path, prepare_endpoints


def generate_map(
    verbose: bool = True, persist_artifacts: bool = True, language: str = "en"
) -> Grid:
    if verbose:
        print(
            f"[1] Generating procedural map ({config.MAP_H}x{config.MAP_W}, seed={config.MAP_DEFAULT_SEED})..."
        )

    generation_started = time.perf_counter_ns()
    grid = create_map(
        h=config.MAP_H,
        w=config.MAP_W,
        seed=config.MAP_DEFAULT_SEED,
        connectivity=config.CONNECTIVITY,
        max_slope_deg=config.MAX_SLOPE_DEG,
    )

    grid.generation_runtime_sec = (time.perf_counter_ns() - generation_started) / 1e9
    if verbose:
        print(
            "Generation accepted: "
            f"base_seed={grid.base_seed}, "
            f"effective_seed={grid.effective_seed}, "
            f"generation_attempt={grid.generation_attempt}"
        )

    if persist_artifacts:
        persist_map(grid, verbose=verbose, language=language)
    return grid


def persist_map(
    grid: Grid,
    start: tuple[int, int] | None = None,
    goal: tuple[int, int] | None = None,
    verbose: bool = False,
    language: str = "en",
) -> None:
    start, goal = prepare_endpoints(grid, start=start, goal=goal)
    map_dir = get_project_path(get_output_directory()) / MAP_DIRECTORY_NAME
    map_dir.mkdir(parents=True, exist_ok=False)
    map_json_path = map_dir / MAP_DATA_FILENAME
    grid.save(map_json_path)
    map_png_path = map_dir / MAP_IMAGE_FILENAME
    render_tactical_map(
        grid=grid,
        title=presentation_text(language, "Base map", "Mapa base"),
        save_path=str(map_png_path),
        endpoints=(start, goal),
        subtitle=presentation_text(
            language, f"Seed: {grid.base_seed}", f"Semente: {grid.base_seed}"
        ),
        language=language,
    )
    if verbose:
        print(f"Map saved: {map_json_path}")
        print(f"Map render: {map_png_path}")
