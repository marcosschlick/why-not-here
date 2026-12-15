import { useEffect, useRef, useState } from "react";
import { fetchMapProfiles } from "../services/api";
import type { MapProfile, SystemConfig } from "../types";
import { presentError, useI18n } from "../i18n";

const reductionDescriptions: Record<string, string> = {
  NONE: "Uses the full grid graph without reduction.",
  BBOX: "Keeps the smallest rectangle containing the optimal and desired paths.",
  FLOODFILL: "Keeps the optimal and desired paths and the region between them.",
  SPARSIFIED:
    "Contracts eligible chains within the rectangle containing both paths.",
  PATH_ONLY:
    "Keeps the nodes and consecutive edges of the optimal and desired paths.",
};

interface ConfigFormProps {
  benchmark: boolean;
  onBenchmarkChange: (enabled: boolean) => void;
  onBeforeGenerate?: (action: () => void) => void;
  onDraftChange: (config: SystemConfig) => void;
  initialConfig: SystemConfig | null;
  onGenerateMap: (config: SystemConfig, benchmark: boolean) => void;
  onAddToQueue: (config: SystemConfig, benchmark: boolean) => Promise<number>;
  onImportConfig?: (data: Record<string, unknown>, benchmark: boolean) => void;
  onImportBatchConfigs?: (
    configs: {
      name: string;
      data: Record<string, unknown>;
    }[],
    benchmark: boolean,
  ) => void;
  isGenerating: boolean;
  workflowMode: "run" | "create";
  onSwitchWorkflowMode: (mode: "run" | "create") => void;
  activeMode: "individual" | "queue";
  onSwitchMode: (mode: "individual" | "queue") => void;
  queueCount: number;
}
export function ConfigForm({
  benchmark,
  onBenchmarkChange,
  onBeforeGenerate,
  onDraftChange,
  initialConfig,
  onGenerateMap,
  onAddToQueue,
  onImportConfig,
  onImportBatchConfigs,
  isGenerating,
  workflowMode,
  onSwitchWorkflowMode,
  activeMode,
  onSwitchMode,
  queueCount,
}: ConfigFormProps) {
  const { language, t, n } = useI18n();
  const [mapSizes, setMapSizes] = useState<MapProfile[]>([]);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [mapH, setMapH] = useState<number>(initialConfig?.MAP_H ?? 64);
  const [mapW, setMapW] = useState<number>(initialConfig?.MAP_W ?? 128);
  useEffect(() => {
    let active = true;
    fetchMapProfiles()
      .then((profiles) => {
        if (active) setMapSizes(profiles);
      })
      .catch((error: Error) => {
        if (active)
          setProfilesError(
            presentError(
              language,
              error,
              "Failed to load automatic map profiles.",
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [language]);
  const [connectivity, setConnectivity] = useState<number>(
    initialConfig?.CONNECTIVITY ?? 8,
  );
  const [ispModel, setIspModel] = useState<"NORMAL" | "BRANDAO">(
    initialConfig?.ISP_MODEL ?? "NORMAL",
  );
  const [reductionMethod, setReductionMethod] = useState<string>(
    initialConfig?.ISP_MODEL === "BRANDAO"
      ? "NONE"
      : (initialConfig?.DEFAULT_REDUCTION_METHOD ?? "NONE"),
  );
  const [useIncremental, setUseIncremental] = useState<boolean>(
    initialConfig?.USE_INCREMENTAL_SOLVER ?? false,
  );
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [solver, setSolver] = useState<string>(
    initialConfig?.DEFAULT_SOLVER ?? "HIGHS",
  );
  const [timeBudget, setTimeBudget] = useState(
    initialConfig?.ISP_TIME_BUDGET_SEC ?? 1800,
  );
  const [incrementalAstarScope, setIncrementalAstarScope] = useState<string>(
    initialConfig?.ISP_MODEL === "BRANDAO"
      ? "GLOBAL"
      : (initialConfig?.INCREMENTAL_ASTAR_SCOPE ?? "GLOBAL"),
  );
  const isBrandao = ispModel === "BRANDAO";
  function handleIspModelChange(nextModel: "NORMAL" | "BRANDAO") {
    setIspModel(nextModel);
    if (nextModel === "BRANDAO") {
      setReductionMethod("NONE");
      setIncrementalAstarScope("GLOBAL");
    }
  }
  const [mapSeed, setMapSeed] = useState<number>(
    initialConfig?.MAP_DEFAULT_SEED ?? 42,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState<boolean>(false);
  const selectedProfile = mapSizes.find(
    (size) => size.height === mapH && size.width === mapW,
  );
  function handleMapSizeChange(value: string) {
    const selectedSize = mapSizes.find(
      (option) => `${option.height}x${option.width}` === value,
    );
    if (!selectedSize) return;
    setMapH(selectedSize.height);
    setMapW(selectedSize.width);
  }
  function getCurrentConfig(): SystemConfig {
    return {
      ...(initialConfig || {}),
      ...(selectedProfile?.parameters ?? {}),
      MAP_H: Number(mapH),
      MAP_W: Number(mapW),
      CELL_SIZE: 1,
      CONNECTIVITY: Number(connectivity),
      DEFAULT_REDUCTION_METHOD: isBrandao ? "NONE" : reductionMethod,
      USE_INCREMENTAL_SOLVER: useIncremental,
      MAP_DEFAULT_SEED: Number(mapSeed),
      DEFAULT_SOLVER: solver,
      ISP_TIME_BUDGET_SEC: Number(timeBudget),
      ISP_MODEL: ispModel,
      INCREMENTAL_ASTAR_SCOPE: isBrandao ? "GLOBAL" : incrementalAstarScope,
    };
  }
  const draftRef = useRef<SystemConfig | null>(null);
  useEffect(() => {
    draftRef.current = getCurrentConfig();
  });
  useEffect(
    () => () => {
      if (draftRef.current) onDraftChange(draftRef.current);
    },
    [onDraftChange],
  );
  function handleDirectRun() {
    const generate = () => {
      onGenerateMap(getCurrentConfig(), benchmark);
    };
    if (onBeforeGenerate) onBeforeGenerate(generate);
    else generate();
  }
  async function handleAddQueue() {
    const count = await onAddToQueue(getCurrentConfig(), benchmark);
    if (!count) return;
    setFeedback(
      t("{count} {kind} added to queue", {
        count: n(count),
        kind: workflowMode === "create" ? t("configurations") : t("executions"),
      }),
    );
    setTimeout(() => setFeedback(null), 2500);
  }
  async function handleImportFiles(files: FileList | null) {
    if (!files?.length) return;
    setIsImporting(true);
    try {
      const items = await Promise.all(
        Array.from(files, async (file) => ({
          name: file.name,
          data: JSON.parse(await file.text()) as Record<string, unknown>,
        })),
      );
      if (activeMode === "queue") onImportBatchConfigs?.(items, benchmark);
      else onImportConfig?.(items[0].data, benchmark);
    } catch {
      setImportError(t("Failed to import configuration."));
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }
  return (
    <div className="config-card">
      <div
        className="mode-tabs"
        role="tablist"
        aria-label={t("Operational Mode")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={workflowMode === "run"}
          className={`mode-tab ${workflowMode === "run" ? "active" : ""}`}
          onClick={() => onSwitchWorkflowMode("run")}
        >
          {t("Run Experiment")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workflowMode === "create"}
          className={`mode-tab ${workflowMode === "create" ? "active" : ""}`}
          onClick={() => onSwitchWorkflowMode("create")}
        >
          {t("Create Configuration")}
        </button>
      </div>

      <div
        className="mode-tabs"
        role="tablist"
        aria-label={t("Execution Mode")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "individual"}
          className={`mode-tab ${activeMode === "individual" ? "active" : ""}`}
          onClick={() => onSwitchMode("individual")}
        >
          {t("Single Run")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "queue"}
          className={`mode-tab ${activeMode === "queue" ? "active" : ""}`}
          onClick={() => onSwitchMode("queue")}
        >
          <span>{t("Batch Queue")}</span>
          {queueCount > 0 && <span className="tab-badge">{n(queueCount)}</span>}
        </button>
      </div>

      <fieldset className="config-fieldset">
        <legend>{t("Pipeline Configuration")}</legend>

        <div className="config-form-section">
          <div className="config-form-grid-pair">
            <div className="form-group">
              <label htmlFor="mapSize">
                <span>{t("Map Size")}</span>
                <span className="form-group-hint">
                  {t("Approved resolutions")}
                </span>
              </label>
              <select
                id="mapSize"
                value={`${mapH}x${mapW}`}
                onChange={(e) => handleMapSizeChange(e.target.value)}
              >
                {!mapSizes.some(
                  (size) => size.height === mapH && size.width === mapW,
                ) && (
                  <option value={`${mapH}x${mapW}`}>
                    {n(mapH)}×{n(mapW)}
                  </option>
                )}
                {mapSizes.map((option) => (
                  <option
                    key={`${option.height}x${option.width}`}
                    value={`${option.height}x${option.width}`}
                  >
                    {n(option.height)}×{n(option.width)}
                  </option>
                ))}
              </select>
              {profilesError && (
                <span className="field-error-message" role="alert">
                  {profilesError}
                </span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="connectivity">
                <span>{t("Connectivity")}</span>
                <span className="form-group-hint">{t("Neighborhood")}</span>
              </label>
              <select
                id="connectivity"
                value={connectivity}
                onChange={(e) => setConnectivity(Number(e.target.value))}
              >
                <option value={8}>
                  {t("8-Connected (Chebyshev / Diagonal)")}
                </option>
                <option value={4}>
                  {t("4-Connected (Manhattan / Orthogonal)")}
                </option>
              </select>
            </div>
          </div>

          <div className="config-strategy-grid">
            <div className="strategy-column">
              <div className="form-group">
                <label htmlFor="ispModel">
                  <span>{t("ISP Model")}</span>
                  <span className="form-group-hint">
                    {t("Cost and intervention model")}
                  </span>
                </label>
                <select
                  id="ispModel"
                  aria-describedby="isp-model-description"
                  disabled={benchmark}
                  value={ispModel}
                  onChange={(e) =>
                    handleIspModelChange(e.target.value as "NORMAL" | "BRANDAO")
                  }
                >
                  <option value="NORMAL">{t("Normal")}</option>
                  <option value="BRANDAO">{t("Brandao-like")}</option>
                </select>
                <span
                  id="isp-model-description"
                  className="benchmark-description"
                >
                  {benchmark
                    ? t("Benchmark runs both Normal and Brandao-like scenarios.")
                    : isBrandao
                      ? t(
                          "Two-class 1:8 terrain-assignment model without slope effects; requires None reduction and Global A*.",
                        )
                      : t(
                          "Full traversal model with cell openings, slopes, and speed limits.",
                        )}
                </span>
              </div>
            </div>

            <div className="strategy-column">
              <div className="form-group">
                <label htmlFor="reductionMethod">
                  <span>{t("Graph Reduction")}</span>
                  <span className="form-group-hint">
                    {t("Pruning strategy")}
                  </span>
                </label>
                <select
                  id="reductionMethod"
                  aria-describedby="reduction-description"
                  disabled={benchmark || isBrandao}
                  value={reductionMethod}
                  onChange={(e) => setReductionMethod(e.target.value)}
                >
                  <option value="NONE">{t("None (Full Grid Graph)")}</option>
                  <option value="BBOX">{t("BBOX (Bounding Box)")}</option>
                  <option value="FLOODFILL">
                    {t("Floodfill (Region Between Paths)")}
                  </option>
                  <option value="SPARSIFIED">
                    {t("Sparsified (Chain Contraction)")}
                  </option>
                  <option value="PATH_ONLY">
                    {t("Path Only (Path Edges)")}
                  </option>
                </select>
                <span
                  id="reduction-description"
                  className="benchmark-description"
                >
                  {isBrandao
                    ? t("Brandao-like requires no graph reduction (None).")
                    : t(reductionDescriptions[reductionMethod])}
                </span>
              </div>
            </div>

            <div className="strategy-column">
              <div className="form-group">
                <label htmlFor="incrementalToggle">
                  <span>{t("Incremental Solver")}</span>
                  <span className="form-group-hint">
                    {t("Cutting-plane method")}
                  </span>
                </label>
                <div className="toggle-container">
                  <button
                    type="button"
                    id="incrementalToggle"
                    disabled={benchmark}
                    role="switch"
                    aria-checked={useIncremental}
                    aria-describedby="incremental-description"
                    className={`toggle-btn ${useIncremental ? "active" : ""}`}
                    onClick={() => setUseIncremental(!useIncremental)}
                  >
                    <span className="toggle-label">
                      {useIncremental
                        ? t("Active (Incremental)")
                        : t("Inactive (Monolithic)")}
                    </span>
                    <span className="switch-pill">
                      <span className="switch-knob" />
                    </span>
                  </button>
                </div>
                <span
                  id="incremental-description"
                  className="benchmark-description"
                >
                  {t("Runs one scenario per map and route outside benchmark.")}
                </span>
              </div>
            </div>
            <div className="strategy-column">
              <div className="form-group">
                <label htmlFor="incrementalAstarScope">
                  <span>{t("Incremental A* Scope")}</span>
                  <span className="form-group-hint">
                    {t("Competing paths search")}
                  </span>
                </label>
                <select
                  id="incrementalAstarScope"
                  aria-describedby="incremental-scope-description"
                  value={incrementalAstarScope}
                  onChange={(event) =>
                    setIncrementalAstarScope(event.target.value)
                  }
                  disabled={
                    benchmark ||
                    isBrandao ||
                    !useIncremental ||
                    reductionMethod === "NONE"
                  }
                >
                  <option value="GLOBAL">{t("Global Grid")}</option>
                  <option value="SUBGRAPH">{t("Reduced Subgraph")}</option>
                </select>
                <span
                  id="incremental-scope-description"
                  className="benchmark-description"
                >
                  {benchmark
                    ? t(
                        "Benchmark runs both scopes for reduced graphs; None uses global search only.",
                      )
                    : isBrandao
                      ? t(
                          "Brandao-like incremental solver always uses global A* search.",
                        )
                      : incrementalAstarScope === "SUBGRAPH"
                        ? t(
                            "Searches the subgraph and validates optimal candidates on the full grid.",
                          )
                        : t(
                            "Searches for competing paths across the full grid.",
                          )}
                </span>
              </div>
            </div>
            <div className="strategy-column benchmark-setting">
              <div className="form-group">
                <label htmlFor="benchmarkToggle">
                  <span>{t("Benchmark")}</span>
                  <span className="form-group-hint">
                    {t("16 scenarios per map")}
                  </span>
                </label>
                <div className="toggle-container">
                  <button
                    type="button"
                    id="benchmarkToggle"
                    aria-label={t("Benchmark")}
                    role="switch"
                    aria-checked={benchmark}
                    aria-describedby="benchmark-description"
                    className={`toggle-btn ${benchmark ? "active" : ""}`}
                    onClick={() => onBenchmarkChange(!benchmark)}
                    disabled={isGenerating}
                  >
                    <span className="toggle-label">
                      {benchmark ? t("On") : t("Off")}
                    </span>
                    <span className="switch-pill">
                      <span className="switch-knob" />
                    </span>
                  </button>
                </div>
                <span
                  id="benchmark-description"
                  className="benchmark-description"
                >
                  {workflowMode === "create"
                    ? t(
                        "Saves sixteen configurations per map: fourteen normal and two Brandao.",
                      )
                    : t(
                        "Runs fourteen normal combinations plus Brandao monolithic and incremental without reduction.",
                      )}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div
          className={`advanced-settings-section ${isAdvancedOpen ? "is-open" : ""}`}
        >
          <button
            type="button"
            className="advanced-settings-summary"
            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
            aria-expanded={isAdvancedOpen}
            aria-controls="advanced-settings-collapse-region"
          >
            <div className="advanced-summary-title-row">
              <span className="advanced-summary-icon" aria-hidden="true">
                ▶
              </span>
              <div className="advanced-summary-content">
                <span className="advanced-summary-title">
                  {t("Advanced Settings")}
                </span>
                <span className="advanced-summary-desc">
                  {t("Solver limits and map seed")}
                </span>
              </div>
            </div>
            <span className="advanced-settings-badge">
              {t("Automatic terrain")}
            </span>
          </button>

          <div
            id="advanced-settings-collapse-region"
            className={`advanced-settings-collapse ${isAdvancedOpen ? "is-expanded" : ""}`}
            aria-hidden={!isAdvancedOpen}
          >
            <div className="advanced-settings-collapse-inner">
              <div className="advanced-settings-body">
                <div className="advanced-group">
                  <h4 className="advanced-group-title">
                    {t("Planning & Execution")}
                  </h4>
                  <div className="form-grid">
                    <div className="form-group">
                      <label htmlFor="mapSeed">
                        <span>{t("Map Default Seed")}</span>
                        <span className="form-group-hint">
                          {t("Noise RNG seed")}
                        </span>
                      </label>
                      <input
                        id="mapSeed"
                        type="number"
                        value={mapSeed}
                        onChange={(e) => setMapSeed(Number(e.target.value))}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="defaultSolver">
                        <span>{t("MILP Solver")}</span>
                        <span className="form-group-hint">
                          {t("HiGHS engine")}
                        </span>
                      </label>
                      <select
                        id="defaultSolver"
                        value={solver}
                        onChange={(e) => setSolver(e.target.value)}
                      >
                        <option value="HIGHS">HIGHS</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="ispTimeBudget">
                        <span>{t("Scenario Time Budget (sec)")}</span>
                        <span className="form-group-hint">
                          {t(
                            "Preparation through validation; cooperative deadline",
                          )}
                        </span>
                      </label>
                      <input
                        id="ispTimeBudget"
                        type="number"
                        min={0.001}
                        step="any"
                        value={timeBudget}
                        onChange={(event) =>
                          setTimeBudget(Number(event.target.value))
                        }
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="form-actions-row">
          <div className="primary-actions">
            {activeMode === "individual" && (
              <button
                type="button"
                className="btn btn-vibrant"
                onClick={handleDirectRun}
                disabled={isGenerating}
              >
                {isGenerating ? t("Generating Map...") : t("Generate Map")}
              </button>
            )}

            {activeMode === "queue" && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleAddQueue}
                disabled={isGenerating}
              >
                {workflowMode === "create"
                  ? t("+ Add Configuration")
                  : t("+ Add to Queue")}
              </button>
            )}

            {workflowMode !== "create" && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => fileInputRef.current?.click()}
                disabled={isGenerating || isImporting}
                title={
                  activeMode === "queue"
                    ? t(
                        "Import one or more configuration JSON files into the queue",
                      )
                    : t("Import configuration JSON and load alternative route")
                }
              >
                {isImporting ? t("Opening...") : t("Import Configuration")}
              </button>
            )}
          </div>

          {feedback && <span className="action-feedback">{feedback}</span>}
        </div>
      </fieldset>

      {importError && (
        <div
          id="import-error"
          className="validation-toast"
          role="alert"
          aria-live="assertive"
        >
          <span>{importError}</span>
          <button
            type="button"
            className="alert-close"
            onClick={() => setImportError(null)}
            aria-label={t("Dismiss notification")}
          >
            &times;
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        multiple={activeMode === "queue"}
        hidden
        onChange={(event) => void handleImportFiles(event.target.files)}
      />
    </div>
  );
}
