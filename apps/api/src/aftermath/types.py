"""Shapes shared with packages/contracts and packages/simulation. Keys keep their JSON names."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Literal, NotRequired, TypedDict

# ---------------------------------------------------------------- authored content

HypothesisKind = Literal["sound", "misconception", "barrier", "uncertain"]
MetricOp = Literal[">=", "<=", "=="]
Representation = Literal["visual3d", "text", "table", "manipulative"]


class BktParams(TypedDict):
    prior: float
    slip: float
    guess: float
    transit: float


class Concept(TypedDict):
    id: str
    version: int
    title: str
    district: str
    summary: str
    prerequisites: list[str]
    objectives: list[str]
    bkt: BktParams


class Hypothesis(TypedDict):
    id: str
    kind: HypothesisKind
    misconceptionId: NotRequired[str]
    label: str
    plain: str
    prior: float


class MasteryEvidence(TypedDict):
    conceptIds: list[str]
    correct: bool


class Signal(TypedDict):
    id: str
    description: str
    outcomes: list[str]
    likelihoods: dict[str, list[float]]
    mastery: NotRequired[dict[str, MasteryEvidence]]


class DiagnosticModel(TypedDict):
    hypotheses: list[Hypothesis]
    signals: list[Signal]
    abstainBelow: float
    minMargin: float
    maxProbes: int


class Objective(TypedDict):
    id: str
    description: str
    metric: str
    op: MetricOp
    value: int
    conceptIds: list[str]


class PredictionTarget(TypedDict):
    metric: str
    label: str
    unit: str
    conceptIds: list[str]
    tolerancePct: int
    absTolerance: int


class ActionSpec(TypedDict):
    type: str
    description: str
    params: dict[str, Literal["integer", "string", "enum"]]


class Scenario(TypedDict):
    id: str
    variantOf: NotRequired[str]
    independent: NotRequired[bool]
    version: int
    seed: int
    kind: str
    district: str
    title: str
    briefing: str
    initialState: dict[str, Any]
    rules: dict[str, int | str | bool]
    actionSchema: list[ActionSpec]
    conceptIds: list[str]
    objectives: list[Objective]
    predictionTargets: list[PredictionTarget]
    assessmentIds: list[str]
    transferAssessmentIds: list[str]
    interventionIds: list[str]
    accessibleDescriptions: dict[str, str]
    simplifications: list[str]
    diagnostics: DiagnosticModel


class Misconception(TypedDict):
    id: str
    conceptId: str
    title: str
    description: str
    evidence: list[str]
    competingHypotheses: list[str]
    probes: list[str]


class Option(TypedDict):
    id: str
    label: str


class NumericValidator(TypedDict):
    type: Literal["numeric"]
    target: float
    tolerance: float
    unit: str


class ChoiceValidator(TypedDict):
    type: Literal["choice"]
    options: list[Option]
    correct: str


class VectorValidator(TypedDict):
    type: Literal["vector"]
    labels: list[str]
    target: list[float]
    tolerance: float
    total: NotRequired[float]
    unit: str


AnswerValidator = NumericValidator | ChoiceValidator | VectorValidator


class AssessmentDiagnostic(TypedDict):
    signalId: str
    outcomes: dict[str, str]


class Assessment(TypedDict):
    id: str
    version: int
    conceptIds: list[str]
    context: str
    prompt: str
    independent: bool
    role: Literal["baseline", "probe", "retry", "transfer", "post"]
    form: NotRequired[str]
    rubric: list[str]
    answerValidator: AnswerValidator
    hint: NotRequired[str]
    diagnostic: NotRequired[AssessmentDiagnostic]
    explanation: str


class LabPrediction(TypedDict):
    prompt: str
    options: list[Option]
    correct: str


class LabSpec(TypedDict):
    type: str
    hypothesis: str
    params: dict[str, Any]
    prediction: LabPrediction
    takeaway: str


class Intervention(TypedDict):
    id: str
    version: int
    kind: Literal["lab", "probe", "worked-example", "clarification"]
    title: str
    summary: str
    targetConcepts: list[str]
    hypothesisIds: list[str]
    expectedObservations: Signal
    burden: float
    representations: list[Representation]
    prerequisites: list[str]
    lab: NotRequired[LabSpec]
    assessmentId: NotRequired[str]
    body: NotRequired[list[str]]


class ContentBundle(TypedDict):
    concepts: list[Concept]
    scenarios: list[Scenario]
    misconceptions: list[Misconception]
    interventions: list[Intervention]
    assessments: list[Assessment]


# ---------------------------------------------------------------- learner model

ObservationSource = Literal["assessment", "prediction", "gameplay-signal", "lab", "self-report"]


class Observation(TypedDict):
    id: str
    source: ObservationSource
    refId: str
    scenarioId: NotRequired[str]
    conceptIds: list[str]
    correct: NotRequired[bool]
    answer: NotRequired[object]
    signalId: NotRequired[str]
    outcome: NotRequired[str]
    assisted: bool
    independent: bool
    seq: int


class MasteryStep(TypedDict):
    obsId: str
    before: float
    after: float
    correct: bool
    assisted: bool


class MasteryEntry(TypedDict):
    conceptId: str
    p: float
    n: int
    nIndependent: int
    nAssisted: int
    nCorrect: int
    history: list[MasteryStep]


class EvidenceItem(TypedDict):
    obsId: str
    signalId: str
    outcome: str


class HypothesisPosterior(TypedDict):
    scenarioId: str
    posterior: dict[str, float]
    evidence: list[EvidenceItem]
    probesUsed: int


class LearnerState(TypedDict):
    mastery: dict[str, MasteryEntry]
    hypotheses: dict[str, HypothesisPosterior]
    processed: list[str]
    exposures: dict[str, int]


class RankedHypothesis(TypedDict):
    id: str
    p: float


class Diagnosis(TypedDict):
    scenarioId: str
    abstain: bool
    leading: RankedHypothesis | None
    runnerUp: RankedHypothesis | None
    ranked: list[RankedHypothesis]
    entropyBits: float
    reason: str


class RankedIntervention(TypedDict):
    interventionId: str
    score: float
    expectedInfoGainBits: float
    relevance: float
    burden: float
    eligible: bool
    excludedReason: NotRequired[str]


class AnswerResult(TypedDict):
    correct: bool
    outcome: str | None
    feedback: str


# ---------------------------------------------------------------- simulation

Status = Literal["planning", "running", "complete"]
Confidence = Literal["low", "medium", "high"]
RejectCodeName = Literal[
    "unknown-action", "bad-params", "wrong-phase", "out-of-bounds", "unknown-target", "insufficient-resource"
]
EventValue = str | int | bool | list[str] | list[int] | None


class Prediction(TypedDict):
    metric: str
    value: int
    confidence: Confidence | None


class ResolvedPrediction(Prediction):
    actual: int
    correct: bool


class BaseState(TypedDict):
    """Fields shared by every scenario state. Every number is an integer."""

    kind: str
    scenarioId: str
    scenarioVersion: int
    seed: int
    tick: int
    maxTicks: int
    status: Status
    paused: bool
    predictions: list[Prediction]
    resolved: list[ResolvedPrediction]
    inspected: list[str]


class DomainEvent(TypedDict):
    type: str
    tick: int
    data: dict[str, EventValue]


class RejectCode(TypedDict):
    code: RejectCodeName
    message: str


class Fact(TypedDict):
    label: str
    value: str


class Entity(TypedDict):
    id: str
    kind: str
    label: str
    summary: str
    status: Literal["ok", "warning", "critical", "inactive"]
    statusText: str
    facts: list[Fact]


class GameplaySignal(TypedDict):
    signalId: str
    outcome: str


@dataclass(frozen=True)
class Transition[S: BaseState]:
    """The result of one action. A refused action carries the input state and an error."""

    ok: bool
    state: S
    events: list[DomainEvent] = field(default_factory=list)
    error: RejectCode | None = None


@dataclass(frozen=True)
class Ticked[S: BaseState]:
    state: S
    events: list[DomainEvent]


@dataclass(frozen=True)
class ScenarioModule[S: BaseState]:
    """A scenario kind. Every function is pure: it never changes the state it is given."""

    kind: str
    init: Callable[[Scenario], S]
    domain: Callable[[S, dict[str, object], Scenario], Transition[S] | None]
    tick: Callable[[S, Scenario], Ticked[S]]
    metrics: Callable[[S], dict[str, int]]
    entities: Callable[[S, Scenario], list[Entity]]
    signals: Callable[[S, Scenario], list[GameplaySignal]]
    signal_outcomes: dict[str, tuple[str, ...]]
    explain: Callable[[S, Scenario, str | None], list[str]]
    invariants: Callable[[S, Scenario], list[str]]
