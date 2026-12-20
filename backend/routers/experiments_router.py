"""A/B tests of persona prompts: start one per category, read the results, stop it and optionally promote B."""
import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException

import experiments
from auth import require_senior_or_above
from db import AuditLogModel, ExperimentModel, PersonaModel, get_session
from schemas.experiment import Experiment, ExperimentCreate, ExperimentStop
from schemas.user import User

router = APIRouter(prefix="/experiments", tags=["experiments"])


def _out(session, e: ExperimentModel) -> Experiment:
    return Experiment(
        id=e.id, category=e.category, name=e.name, hypothesis=e.hypothesis, variant_b_prompt=e.variant_b_prompt,
        min_detectable_lift=e.min_detectable_lift, baseline_rate=e.baseline_rate,
        planned_n_per_variant=e.planned_n_per_variant, status=e.status, outcome=e.outcome,
        started_at=e.started_at, stopped_at=e.stopped_at, **experiments.results(session, e),
    )


@router.get("", response_model=list[Experiment])
def list_experiments(current_user: User = Depends(require_senior_or_above)):
    session = get_session()
    try:
        return [_out(session, e) for e in session.query(ExperimentModel).order_by(ExperimentModel.id.desc()).all()]
    finally:
        session.close()


@router.post("", response_model=Experiment, status_code=201)
def start_experiment(body: ExperimentCreate, current_user: User = Depends(require_senior_or_above)):
    session = get_session()
    try:
        if session.query(ExperimentModel).filter_by(category=body.category, status="running").first():
            raise HTTPException(status_code=409, detail=f"An A/B test is already running for {body.category}. Stop it first.")
        if not session.query(PersonaModel).filter_by(category=body.category).first():
            raise HTTPException(status_code=404, detail=f"No persona for {body.category}")
        baseline = experiments.planning_baseline(session, body.category)
        e = ExperimentModel(
            category=body.category, name=body.name, hypothesis=body.hypothesis, variant_b_prompt=body.variant_b_prompt,
            min_detectable_lift=body.min_detectable_lift, baseline_rate=round(baseline, 4),
            planned_n_per_variant=experiments.sample_size_per_variant(baseline, body.min_detectable_lift),
            created_by_user_id=current_user.id,
        )
        session.add(e)
        session.flush()
        session.add(AuditLogModel(user_id=current_user.id, action="experiment_start", target_type="experiment",
                                  target_id=str(e.id), metadata_json=json.dumps({"category": e.category})))
        session.commit()
        return _out(session, e)
    finally:
        session.close()


@router.post("/{experiment_id}/stop", response_model=Experiment)
def stop_experiment(experiment_id: int, body: ExperimentStop, current_user: User = Depends(require_senior_or_above)):
    session = get_session()
    try:
        e = session.get(ExperimentModel, experiment_id)
        if not e:
            raise HTTPException(status_code=404, detail="Experiment not found")
        if e.status != "running":
            raise HTTPException(status_code=409, detail="This A/B test has already stopped")
        if body.promote_b:
            persona = session.query(PersonaModel).filter_by(category=e.category).first()
            persona.prompt_template = e.variant_b_prompt
            persona.version += 1
            persona.updated_at = datetime.utcnow()
            persona.updated_by_user_id = current_user.id
            session.add(AuditLogModel(user_id=current_user.id, action="persona_edit", target_type="persona",
                                      target_id=e.category, metadata_json=json.dumps({"from_experiment": e.id})))
        e.status, e.outcome, e.stopped_at = "stopped", "promoted_b" if body.promote_b else "kept_a", datetime.utcnow()
        session.add(AuditLogModel(user_id=current_user.id, action="experiment_stop", target_type="experiment",
                                  target_id=str(e.id), metadata_json=json.dumps({"outcome": e.outcome})))
        session.commit()
        return _out(session, e)
    finally:
        session.close()
