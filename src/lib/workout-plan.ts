export type WorkoutExerciseDraft = {
  exercise_name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes?: string | null;
};

export function validWorkoutDraft(title: string, exercises: WorkoutExerciseDraft[]) {
  return title.trim().length >= 2 && title.trim().length <= 80 && exercises.length > 0 && exercises.length <= 100 &&
    exercises.every((exercise) => exercise.exercise_name.trim().length > 0 && exercise.exercise_name.length <= 80 &&
      Number.isInteger(exercise.sets) && exercise.sets >= 1 && exercise.sets <= 30 &&
      exercise.reps.trim().length > 0 && exercise.reps.length <= 20 &&
      Number.isInteger(exercise.rest_seconds) && exercise.rest_seconds >= 0 && exercise.rest_seconds <= 1800);
}
