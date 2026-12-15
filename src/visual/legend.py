import textwrap

import matplotlib.patches as mpatches
import matplotlib.pyplot as plt
from matplotlib import patheffects
from matplotlib.legend_handler import HandlerBase
from matplotlib.lines import Line2D

from ..grid import Grid
from ..incremental.explanation import TERRAIN_NAMES, presentation_text
from ..isp import SemanticModifications
from .style import (
    BRANDAO_BLOCKED_COLOR,
    GOAL_COLOR,
    GOAL_EDGE_COLOR,
    MODIFICATION_CELL_OPENING_COLOR,
    MODIFICATION_EDGE_COLOR,
    MODIFICATION_ENVIRONMENTAL_SPEED_COLOR,
    MODIFICATION_ROBOT_CAPABILITY_COLOR,
    MODIFICATION_SLOPE_COLOR,
    MODIFICATION_TERRAIN_COLOR,
    OPTIMAL_PATH_COLOR,
    REDUCTION_EXCLUDED_COLOR,
    ROUTE_WIDTH,
    START_COLOR,
    START_EDGE_COLOR,
    USER_PATH_COLOR,
    USER_PATH_OUTLINE_COLOR,
    USER_PATH_OUTLINE_WIDTH,
    terrain_color_rgb,
)


class SharedRouteHandle(Line2D):
    def __init__(self, label: str) -> None:
        super().__init__([], [], label=label)


class SharedRouteHandler(HandlerBase):
    def create_artists(
        self,
        legend,
        original_handle,
        xdescent,
        ydescent,
        width,
        height,
        fontsize,
        transform,
    ):
        line_start = xdescent
        line_end = xdescent + width
        optimal_y = ydescent + height * 0.68
        alternative_y = ydescent + height * 0.35
        return [
            Line2D(
                [line_start, line_end],
                [optimal_y, optimal_y],
                color=OPTIMAL_PATH_COLOR,
                linewidth=2,
                solid_capstyle="round",
                transform=transform,
            ),
            _outlined_alternative_line(
                Line2D(
                    [line_start, line_end],
                    [alternative_y, alternative_y],
                    color=USER_PATH_COLOR,
                    linewidth=2,
                    solid_capstyle="round",
                    transform=transform,
                )
            ),
        ]


def _outlined_alternative_line(line: Line2D) -> Line2D:
    line.set_path_effects(
        [
            patheffects.Stroke(
                linewidth=2 * USER_PATH_OUTLINE_WIDTH / ROUTE_WIDTH,
                foreground=USER_PATH_OUTLINE_COLOR,
            ),
            patheffects.Normal(),
        ]
    )
    return line


class ModificationDotHandle(Line2D):
    def __init__(self, color: str, label: str) -> None:
        super().__init__([], [], marker="o", markerfacecolor=color, label=label)


class TerrainSlowHandle(ModificationDotHandle):
    pass


class TerrainSlowHandler(HandlerBase):
    def create_artists(self, legend, original_handle, xdescent, ydescent, width, height, fontsize, transform):
        center = (xdescent + width / 2, ydescent + height / 2)
        return [
            mpatches.Circle(center, radius=min(width, height) * 0.39, facecolor=MODIFICATION_TERRAIN_COLOR,
                            edgecolor=MODIFICATION_EDGE_COLOR, linewidth=0.65, transform=transform),
            Line2D([center[0] - width * 0.13, center[0] + width * 0.13], [center[1], center[1]],
                   color=MODIFICATION_EDGE_COLOR, linewidth=2.5, solid_capstyle="round", transform=transform),
            Line2D([center[0] - width * 0.13, center[0] + width * 0.13], [center[1], center[1]],
                   color="#F8F8F8", linewidth=1, solid_capstyle="round", transform=transform),
        ]


class ModificationEdgeHandle(Line2D):
    def __init__(self, color: str, label: str) -> None:
        super().__init__([], [], color=color, linewidth=2.4, label=label)


class ModificationDotHandler(HandlerBase):
    def create_artists(
        self,
        legend,
        original_handle,
        xdescent,
        ydescent,
        width,
        height,
        fontsize,
        transform,
    ):
        center = (xdescent + width / 2, ydescent + height / 2)
        return [
            mpatches.Circle(
                center,
                radius=min(width, height) * 0.39,
                facecolor=original_handle.get_markerfacecolor(),
                edgecolor=MODIFICATION_EDGE_COLOR,
                linewidth=0.65,
                transform=transform,
            ),
        ]


class ModificationEdgeHandler(HandlerBase):
    def create_artists(
        self,
        legend,
        original_handle,
        xdescent,
        ydescent,
        width,
        height,
        fontsize,
        transform,
    ):
        segments = (
            ((0.24, 0.5), (0.76, 0.5)),
            ((0.5, 0.20), (0.5, 0.80)),
            ((0.60, 0.25), (0.76, 0.5)),
            ((0.76, 0.5), (0.60, 0.75)),
        )
        return [
            Line2D(
                [xdescent + first[0] * width, xdescent + last[0] * width],
                [ydescent + first[1] * height, ydescent + last[1] * height],
                color=color,
                linewidth=line_width,
                solid_capstyle="round",
                transform=transform,
            )
            for color, line_width in (
                (MODIFICATION_EDGE_COLOR, 4.4),
                (original_handle.get_color(), 2.4),
            )
            for first, last in segments
        ]


class SpeedHandle(Line2D):
    def __init__(self, color: str, label: str) -> None:
        super().__init__([], [], color=color, label=label)


class SpeedHandler(HandlerBase):
    def create_artists(
        self,
        legend,
        original_handle,
        xdescent,
        ydescent,
        width,
        height,
        fontsize,
        transform,
    ):
        segments = [((0.05, 0.5), (0.95, 0.5))]
        double = original_handle.get_color() == MODIFICATION_ROBOT_CAPABILITY_COLOR
        for tip in (0.95, 0.60) if double else (0.95,):
            segments.extend(
                [((tip - 0.25, 0.10), (tip, 0.5)), ((tip, 0.5), (tip - 0.25, 0.90))]
            )
        return [
            Line2D(
                [xdescent + first[0] * width, xdescent + last[0] * width],
                [ydescent + first[1] * height, ydescent + last[1] * height],
                color=color,
                linewidth=line_width,
                solid_capstyle="round",
                transform=transform,
            )
            for color, line_width in (
                (MODIFICATION_EDGE_COLOR, 3.4),
                (original_handle.get_color(), 1.4),
            )
            for first, last in segments
        ]


def _terrain_label(name: str, speed: float, grid: Grid, language: str) -> str:
    if grid.isp_model == "BRANDAO" and name in {"GRASS", "FOREST"}:
        terrain_name = (
            presentation_text(language, "fast", "rápido")
            if name == "GRASS"
            else presentation_text(language, "slow", "lento")
        )
    elif name in TERRAIN_NAMES:
        terrain_name = TERRAIN_NAMES[name][language == "pt-BR"]
    else:
        terrain_name = name.lower().replace("_", " ")
    formatted_speed = f"{speed:g}"
    if language == "pt-BR":
        formatted_speed = formatted_speed.replace(".", ",")
    return textwrap.fill(f"{terrain_name} ({formatted_speed} m/s)", 38)


def build_tactical_legend(
    ax: plt.Axes,
    grid: Grid,
    modifications: SemanticModifications | None,
    show_optimal_path: bool,
    show_alternative_path: bool,
    show_endpoints: bool,
    language: str = "en",
    show_reduction_excluded: bool = False,
) -> None:
    def text(en: str, pt: str) -> str:
        return presentation_text(language, en, pt)

    handles = []
    section_labels = set()

    def add_section(label: str) -> None:
        handles.append(
            mpatches.Patch(
                facecolor="none",
                edgecolor="none",
                label=label,
            )
        )
        section_labels.add(label)

    if show_optimal_path or show_alternative_path:
        add_section(text("Routes", "Rotas"))
        if show_optimal_path:
            handles.append(
                Line2D(
                    [],
                    [],
                    color=OPTIMAL_PATH_COLOR,
                    linewidth=2,
                    solid_capstyle="round",
                    label=text("p* · Optimal", "p* · Ótima"),
                )
            )
        if show_alternative_path:
            handles.append(
                _outlined_alternative_line(
                    Line2D(
                        [],
                        [],
                        color=USER_PATH_COLOR,
                        linewidth=2,
                        solid_capstyle="round",
                        label=text("p′ · Alternative", "p′ · Alternativa"),
                    )
                )
            )
        if show_optimal_path and show_alternative_path:
            handles.append(
                SharedRouteHandle(text("Shared section", "Trecho compartilhado"))
            )

    if show_endpoints:
        add_section(text("Endpoints", "Início e destino"))
        handles.extend(
            (
                Line2D(
                    [],
                    [],
                    linestyle="none",
                    marker="D",
                    markersize=7,
                    markerfacecolor=START_COLOR,
                    markeredgecolor=START_EDGE_COLOR,
                    label=text("Start", "Início"),
                ),
                Line2D(
                    [],
                    [],
                    linestyle="none",
                    marker="D",
                    markersize=7,
                    markerfacecolor=GOAL_COLOR,
                    markeredgecolor=GOAL_EDGE_COLOR,
                    label=text("Goal", "Destino"),
                ),
            )
        )

    add_section(text("Terrain", "Terreno"))
    handles.extend(
        mpatches.Patch(
            color=terrain_color_rgb(name, brandao=grid.isp_model == "BRANDAO"),
            label=_terrain_label(name, speed, grid, language),
        )
        for name, speed in grid.speeds.items()
        if grid.isp_model != "BRANDAO" or name in {"GRASS", "FOREST"}
    )
    handles.append(
        mpatches.Patch(
            facecolor=BRANDAO_BLOCKED_COLOR
            if grid.isp_model == "BRANDAO"
            else "#777B80",
            edgecolor="#282828",
            hatch="xx",
            label=text("Blocked", "Bloqueado")
            if grid.isp_model == "BRANDAO"
            else text("Obstacle (terrain shade)", "Obstáculo (cor do terreno)"),
        )
    )

    if show_reduction_excluded:
        add_section(text("Graph reduction", "Redução de grafo"))
        handles.append(
            mpatches.Patch(
                facecolor=REDUCTION_EXCLUDED_COLOR,
                edgecolor="#282828",
                linewidth=0.6,
                label=text("Outside reduction", "Fora da redução"),
            )
        )

    if modifications is not None:
        changes = (
            (
                sum(target == "GRASS" for _, target in modifications.terrain_assignments),
                MODIFICATION_TERRAIN_COLOR,
                text("Slow to fast", "Lento para rápido"),
                ModificationDotHandle,
            ),
            (
                sum(target == "FOREST" for _, target in modifications.terrain_assignments),
                MODIFICATION_TERRAIN_COLOR,
                text("Fast to slow", "Rápido para lento"),
                TerrainSlowHandle,
            ),
            (
                len(modifications.cell_openings),
                MODIFICATION_CELL_OPENING_COLOR,
                text("Cells made traversable", "Células tornadas transitáveis"),
                ModificationDotHandle,
            ),
            (
                len(modifications.slope_adjustments),
                MODIFICATION_SLOPE_COLOR,
                text("Directed slopes adjusted", "Inclinações direcionais ajustadas"),
                ModificationEdgeHandle,
            ),
            (
                len(modifications.environmental_speed_edges),
                MODIFICATION_ENVIRONMENTAL_SPEED_COLOR,
                text(
                    "Environmental speed limit removed",
                    "Limite de velocidade ambiental removido",
                ),
                SpeedHandle,
            ),
            (
                len(modifications.robot_capability_edges),
                MODIFICATION_ROBOT_CAPABILITY_COLOR,
                text("Hypothetical robot capability", "Capacidade hipotética do robô"),
                SpeedHandle,
            ),
        )
        if any(count for count, _, _, _ in changes):
            add_section(text("Changes", "Alterações"))
            for count, color, label, handle_type in changes:
                if count:
                    handles.append(
                        handle_type(color, textwrap.fill(f"{label} ({count})", 38))
                    )

    legend = ax.legend(
        handles=handles,
        loc="upper left",
        bbox_to_anchor=(1.02, 1.0),
        borderaxespad=0,
        fontsize=8.5,
        handlelength=1.5,
        labelspacing=0.5,
        framealpha=0.92,
        handler_map={
            SharedRouteHandle: SharedRouteHandler(),
            ModificationDotHandle: ModificationDotHandler(),
            TerrainSlowHandle: TerrainSlowHandler(),
            ModificationEdgeHandle: ModificationEdgeHandler(),
            SpeedHandle: SpeedHandler(),
        },
    )
    for label in legend.get_texts():
        if label.get_text() in section_labels:
            label.set_fontweight("bold")
            label.set_color("#282828")
