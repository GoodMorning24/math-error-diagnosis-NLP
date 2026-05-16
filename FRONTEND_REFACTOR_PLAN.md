# Frontend Refactor Plan: Intelligent Mistake Book System

**Goal:** Transform the current frontend into a comprehensive "AI Exam Strategy Platform" that visualizes the deep data and intelligence provided by the new backend.

**Tech Stack:** Vue 3, Tailwind CSS, ECharts (for visualizations), Axios.

---

## 1. UX/UI Architecture & Navigation Structure

We will reorganize the frontend navigation to reflect the new "Strategy-First" philosophy:

*   **Dashboard (Strategic Command Center)**
    *   *Target vs Reality*: Gauge chart of Target Score vs Current Estimate.
    *   *Feasibility*: Traffic light indicator (Safe/Risky/Impossible) with AI advice.
    *   *Today's Mission*: Micro-plan task list (Mistakes + Habits).
*   **Mistake Book (The Vault)**
    *   *Filter View*: Filter by Subject, Knowledge Point, "Verified Cause" (Knowledge vs Careless).
    *   *Gallery/List View*: Grid of cards showing problem stem + analysis tags.
    *   *Detail Modal*:
        *   Tab 1: Question & Student Answer (Original).
        *   Tab 2: Deep Analysis (AI Classification, Statistical Proof).
        *   Tab 3: Reflection Log (Interaction History).
*   **Intervention Center (Habit Gym)**
    *   *Check-in Panel*: Daily habit cards (e.g., "Read Affirmation").
    *   *Coach's Corner*: Chat interface for "Heart-to-Heart" feedback.
*   **Print Station (Offline Delivery)**
    *   *Workbook Config*: Select Date Range, Knowledge Points.
    *   *Preview*: Simple PDF preview thumb.
    *   *Download*: Buttons for "Workbook", "Solution Key", "Plan".

---

## 2. Component Roadmap

### Phase 1: Core Data Integration (The "Read" Layer)
*   **`MistakeRepository.ts` (API Layer)**:
    *   Map new endpoints: `/ingest`, `/strategy`, `/habit`, `/print`.
*   **`MistakeCard.vue` (Update)**:
    *   Display new tags: `ErrorCategory` (e.g., "Process Error"), `Difficulty`, `KnowledgePoint`.
    *   Add visual indicator for "Mastery Level".
*   **`MistakeDetail.vue` (New)**:
    *   Rich display of `AnalysisEngine` results.
    *   Interactive "Self-Reflection" input field.

### Phase 2: Strategic Dashboard (The "Plan" Layer)
*   **`StrategySetup.vue`**:
    *   Form to input `Target Score`, `Deadline`, `Daily Hours`.
    *   Visual "Feasibility Gauge" component.
*   **`MacroPlanGantt.vue`**:
    *   Visualize the "Week-by-Week" plan.
    *   Highlight "FOCUS" vs "GIVE UP" topics.
*   **`MicroTaskQueue.vue`**:
    *   Draggable/Checkable list of today's tasks.

### Phase 3: Intervention & Habits (The "Human" Layer)
*   **`HabitTracker.vue`**:
    *   Simple daily toggle buttons.
    *   "Streak" visualization.
*   **`AffirmationModal.vue`**:
    *   Popup with the daily quote requiring user interaction to dismiss.
*   **`CoachFeedback.vue`**:
    *   Text area displaying the latest "Heart-to-Heart" message from the backend.

### Phase 4: Print & Ingestion (The "Action" Layer)
*   **`IngestUpload.vue`**:
    *   Multi-file uploader for Camera images.
    *   Exam Result importer form.
*   **`PrintConfigurator.vue`**:
    *   UI to select filtering options for PDF generation.
    *   Download buttons handling Blob responses.

---

## 3. Implementation Sequence

1.  **API Layer Setup**: Update `src/api/mistake.ts` with all new backend endpoints.
2.  **Dashboard View**: Build `AnalysisDashboard.vue` to show the "Big Picture" (Strategy).
3.  **Mistake Views**: Refactor `StudentMistakeBook.vue` to use the new `MistakeCard` and Detail view.
4.  **Habit & Print**: Implement `InterventionCenter.vue` and `PrintStation.vue`.

---

## 4. Key Technical Considerations

*   **State Management**: Use Pinia to manage the "Current Student Strategy" globally, as it affects all views.
*   **Error Handling**: Graceful degradation if AI analysis is pending (show "Analyzing..." skeletons).
*   **PDF Handling**: Ensure `responseType: 'blob'` is set for print endpoints to handle binary downloads correctly.
