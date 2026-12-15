from dataclasses import dataclass, field

from src.isp.semantics import SemanticModifications


@dataclass
class ClosedLoopResult:
    success: bool
    modifications: SemanticModifications | None
    explanation_text: str
    iterations: int
    competing_paths_count: int
    original_optimal_path: list[tuple[int, int]]
    original_optimal_cost: float
    final_alternative_cost: float
    runtime_sec: float
    solver_status: str
    reduction_method: str = "NONE"
    cost_baseline_text: str = ""
    iteration_metrics: list[dict[str, object]] = field(default_factory=list)
    graph_nodes: int | None = None
    graph_edges: int | None = None
    path_metrics: dict[str, float | int] | None = None
    metrics: dict = field(default_factory=dict)
    prepared_grid: object | None = None
    reduced_graph: object | None = None
    explanation_text_pt: str = ""
