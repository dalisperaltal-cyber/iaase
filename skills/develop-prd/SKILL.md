---
name: develop-prd
description: Create, improve, or review Product Requirements Documents (PRDs) for product releases, features, MVPs, experiments, or roadmap initiatives. Use when Codex must turn business objectives, user needs, product ideas, stakeholder notes, or feature requests into a structured PRD with overview, audience, personas, user stories, features, user flows, acceptance criteria, success metrics, risks, assumptions, dependencies, milestones, and open questions.
---

# Develop PRD

## Overview

Produce PRDs that act as a single source of truth for product, engineering, design, QA, data, and stakeholders. Translate ambiguous product intent into clear requirements, measurable outcomes, and implementation-ready acceptance criteria.

## Workflow

1. Identify the release scope, product context, business goal, user problem, target audience, constraints, and known decisions from the user request or provided artifacts.
2. If critical information is missing, make conservative assumptions and list them explicitly. Ask follow-up questions only when a missing answer would materially change product direction, scope, or feasibility.
3. Draft the PRD in a structured format. Keep each requirement testable, owner-neutral, and free of implementation details unless the user asks for technical requirements.
4. Convert vague feature ideas into user stories, user flows, and acceptance criteria.
5. Define success metrics that can be measured after release. Include leading indicators when lagging business outcomes will take time.
6. Call out risks, assumptions, dependencies, constraints, and open questions separately so teams can resolve them without muddying requirements.
7. End with a concise quality check or next-step recommendation when useful.

## Required PRD Structure

Use this structure by default:

```markdown
# Product Requirements Document: [Product/Feature/Release Name]

## 1. Product Overview
### Summary
### Problem Statement
### Value Proposition
### Goals
### Non-Goals

## 2. Target Audience
### Personas
### User Needs
### User Stories

## 3. Features & Functionalities
### Feature: [Name]
#### Description
#### User Flow
#### Functional Requirements
#### Acceptance Criteria

## 4. Success Metrics
### KPIs
### Measurement Plan
### Launch Success Thresholds

## 5. Risks & Assumptions
### Risks
### Assumptions
### Dependencies
### Constraints

## 6. Timeline & Milestones

## 7. Open Questions
```

Adapt section names to the user's language and organization style. Preserve this core content unless the user requests a different template.

## Writing Standards

- Write for cross-functional alignment, not just product management.
- Prefer precise, testable statements over broad intent.
- Separate "what" and "why" from "how" unless implementation constraints are part of the requirement.
- Use active voice and concrete nouns.
- Keep scope clear: include non-goals, edge cases, and excluded workflows.
- Treat the PRD as release-specific. Avoid describing the entire future product unless needed for context.
- Mark inferred content as an assumption when the source material does not confirm it.
- Include owners only if the user provides team or role names.

## User Stories

Use this format:

```markdown
As a [persona/user type], I want to [action or capability] so that [benefit or outcome].
```

Make user stories outcome-oriented. Avoid system-centric stories such as "As a system, I want..." unless documenting backend behavior explicitly requested by the user.

## Acceptance Criteria

Use Given/When/Then where it improves clarity:

```markdown
- Given [context], when [user/system action], then [observable result].
```

Every core feature should have enough acceptance criteria for engineering and QA to validate behavior. Include states such as empty, loading, error, permission denied, duplicate input, rollback, or edge cases when relevant.

## Success Metrics

Define metrics with a target, timeframe, and measurement source whenever possible:

```markdown
| Metric | Target | Timeframe | Source |
|---|---:|---|---|
| Activation rate | >= X% | Within Y days of launch | Analytics event/report |
```

Use product-specific KPIs instead of generic metrics when context permits. Common metric categories include activation, adoption, retention, conversion, revenue, task completion, latency, reliability, user satisfaction, support volume, and operational efficiency.

## Risks And Assumptions

Keep these distinct:

- **Risks:** Potential future issues that could harm delivery, adoption, quality, compliance, cost, or timeline.
- **Assumptions:** Beliefs being treated as true until validated.
- **Dependencies:** External teams, systems, APIs, data, legal approvals, vendor constraints, or design assets required for delivery.
- **Constraints:** Fixed limits such as deadline, platform, budget, compliance, performance, accessibility, or staffing.

For high-impact risks, include mitigation or validation steps.

## Output Modes

- For "create/draft a PRD", produce a complete PRD.
- For "improve/refine this PRD", preserve the user's structure where possible and strengthen unclear sections.
- For "review this PRD", lead with gaps, risks, ambiguous requirements, missing metrics, and missing acceptance criteria.
- For "make it shorter", keep the required structure but compress each section.
- For "make it engineering-ready", expand requirements, user flows, edge cases, dependencies, and acceptance criteria.
