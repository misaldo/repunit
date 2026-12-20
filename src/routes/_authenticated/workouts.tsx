// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { Dumbbell, Plus, Trash2, Globe, Lock, Users, Search, CalendarDays, ChevronDown, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { validWorkoutDraft, type WorkoutExerciseDraft } from "@/lib/workout-plan";
// Workout tables are not in the generated types yet.
const db = supabase as any;

type Plan = {
  id: string;
  user_id: string;
  title: string;
  workout_day?: string;
  visibility: "public" | "private" | "followers";
  created_at: string;
};
type PlanExercise = { id: string; plan_id: string; exercise_name: string; sets: number; reps: string; rest_seconds: number; notes: string | null; position: number };
type CatalogExercise = { name: string; category: string; popularity: number; image: string; id?: string };
type ExerciseDbEntry = { id: string; name: string; images?: string[]; primaryMuscles?: string[]; category?: string };

const CATALOG: CatalogExercise[] = [
  { name: "Barbell Bench Press", category: "Chest", popularity: 100, image: "Barbell_Bench_Press_-_Medium_Grip" },
  { name: "Barbell Squat", category: "Legs", popularity: 99, image: "Barbell_Squat" },
  { name: "Barbell Deadlift", category: "Back", popularity: 98, image: "Barbell_Deadlift" },
  { name: "Wide-Grip Lat Pulldown", category: "Back", popularity: 97, image: "Wide-Grip_Lat_Pulldown" },
  { name: "Dumbbell Shoulder Press", category: "Shoulders", popularity: 96, image: "Dumbbell_Shoulder_Press" },
  { name: "Dumbbell Bench Press", category: "Chest", popularity: 95, image: "Dumbbell_Bench_Press" },
  { name: "Incline Dumbbell Press", category: "Chest", popularity: 94, image: "Incline_Dumbbell_Press" },
  { name: "Seated Cable Row", category: "Back", popularity: 93, image: "Seated_Cable_Rows" },
  { name: "Leg Press", category: "Legs", popularity: 92, image: "Leg_Press" },
  { name: "Dumbbell Flyes", category: "Chest", popularity: 91, image: "Dumbbell_Flyes" },
  { name: "Romanian Deadlift", category: "Legs", popularity: 90, image: "Romanian_Deadlift" },
  { name: "Pull-up", category: "Back", popularity: 89, image: "Pull-Up" },
  { name: "Lying Leg Curl", category: "Legs", popularity: 88, image: "Lying_Leg_Curls" },
  { name: "Leg Extension", category: "Legs", popularity: 87, image: "Leg_Extensions" },
  { name: "Side Lateral Raise", category: "Shoulders", popularity: 86, image: "Side_Lateral_Raise" },
  { name: "Barbell Curl", category: "Arms", popularity: 85, image: "Barbell_Curl" },
  { name: "Hammer Curl", category: "Arms", popularity: 84, image: "Alternate_Hammer_Curl" },
  { name: "Triceps Pushdown", category: "Arms", popularity: 83, image: "Triceps_Pushdown" },
  { name: "Overhead Press", category: "Shoulders", popularity: 82, image: "Standing_Military_Press" },
  { name: "Face Pull", category: "Shoulders", popularity: 81, image: "Face_Pull" },
  { name: "Cable Crunch", category: "Core", popularity: 80, image: "Cable_Crunch" },
  { name: "Plank", category: "Core", popularity: 79, image: "Plank" },
  { name: "Hip Thrust", category: "Legs", popularity: 78, image: "Barbell_Hip_Thrust" },
  { name: "Front Squat", category: "Legs", popularity: 77, image: "Front_Barbell_Squat" },
  { name: "Goblet Squat", category: "Legs", popularity: 76, image: "Goblet_Squat" },
  { name: "Bulgarian Split Squat", category: "Legs", popularity: 75, image: "Bulgarian_Split_Squat" },
  { name: "Arnold Press", category: "Shoulders", popularity: 74, image: "Arnold_Dumbbell_Press" },
  { name: "Preacher Curl", category: "Arms", popularity: 73, image: "Preacher_Curl" },
  { name: "Skull Crusher", category: "Arms", popularity: 72, image: "EZ-Bar_Skullcrusher" },
  { name: "Standing Calf Raise", category: "Legs", popularity: 71, image: "Standing_Calf_Raise" },
  { name: "T-Bar Row", category: "Back", popularity: 70, image: "T-Bar_Row" },
  { name: "Dips", category: "Chest", popularity: 69, image: "Dips" },
  { name: "Decline Bench Press", category: "Chest", popularity: 68, image: "Decline_Bench_Press" },
  { name: "Incline Bench Press", category: "Chest", popularity: 67, image: "Incline_Bench_Press" },
  { name: "Cable Crossover", category: "Chest", popularity: 66, image: "Cable_Crossover" },
  { name: "Chest Dip", category: "Chest", popularity: 65, image: "Dips_-_Chest_Version" },
  { name: "Bent-Over Barbell Row", category: "Back", popularity: 64, image: "Bent_Over_Barbell_Row" },
  { name: "One-Arm Dumbbell Row", category: "Back", popularity: 63, image: "One-Arm_Dumbbell_Row" },
  { name: "Chin-up", category: "Back", popularity: 62, image: "Chin-Up" },
  { name: "Inverted Row", category: "Back", popularity: 61, image: "Inverted_Row" },
  { name: "Back Extension", category: "Back", popularity: 60, image: "Hyperextensions_(Back_Extensions)" },
  { name: "Good Morning", category: "Back", popularity: 59, image: "Good_Morning" },
  { name: "Hack Squat", category: "Legs", popularity: 58, image: "Hack_Squat" },
  { name: "Walking Lunge", category: "Legs", popularity: 57, image: "Dumbbell_Lunges" },
  { name: "Seated Leg Curl", category: "Legs", popularity: 56, image: "Seated_Leg_Curl" },
  { name: "Calf Press", category: "Legs", popularity: 55, image: "Calf_Press" },
  { name: "Reverse Flyes", category: "Shoulders", popularity: 54, image: "Reverse_Flyes" },
  { name: "Front Raise", category: "Shoulders", popularity: 53, image: "Front_Dumbbell_Raise" },
  { name: "Upright Row", category: "Shoulders", popularity: 52, image: "Upright_Barbell_Row" },
  { name: "Concentration Curl", category: "Arms", popularity: 51, image: "Concentration_Curls" },
  { name: "Incline Dumbbell Curl", category: "Arms", popularity: 50, image: "Incline_Dumbbell_Curl" },
  { name: "Close-Grip Bench Press", category: "Arms", popularity: 49, image: "Close-Grip_Barbell_Bench_Press" },
  { name: "Overhead Triceps Extension", category: "Arms", popularity: 48, image: "Dumbbell_One-Arm_Triceps_Extension" },
  { name: "Bench Dip", category: "Arms", popularity: 47, image: "Bench_Dips" },
  { name: "Wrist Curl", category: "Arms", popularity: 46, image: "Wrist_Circles" },
  { name: "Hanging Leg Raise", category: "Core", popularity: 45, image: "Hanging_Leg_Raise" },
  { name: "Ab Wheel Rollout", category: "Core", popularity: 44, image: "Ab_Roller" },
  { name: "Bicycle Crunch", category: "Core", popularity: 43, image: "Air_Bike" },
  { name: "Russian Twist", category: "Core", popularity: 42, image: "Russian_Twist" },
  { name: "Mountain Climber", category: "Core", popularity: 41, image: "Mountain_Climbers" },
  { name: "Reverse Crunch", category: "Core", popularity: 40, image: "Reverse_Crunch" },
  { name: "Sumo Deadlift", category: "Legs", popularity: 39, image: "Sumo_Deadlift" },
  { name: "Deficit Deadlift", category: "Back", popularity: 38, image: "Deficit_Deadlift" },
  { name: "Incline Dumbbell Flyes", category: "Chest", popularity: 37, image: "Incline_Dumbbell_Flyes" },
  { name: "Machine Chest Press", category: "Chest", popularity: 36, image: "Machine_Bench_Press" },
  { name: "Smith Machine Squat", category: "Legs", popularity: 35, image: "Smith_Machine_Squat" },
  { name: "Seated Dumbbell Shoulder Press", category: "Shoulders", popularity: 34, image: "Seated_Dumbbell_Press" },
  { name: "Cable Lateral Raise", category: "Shoulders", popularity: 33, image: "Cable_Lateral_Raise" },
  { name: "Cable Biceps Curl", category: "Arms", popularity: 32, image: "Cable_Curl" },
  { name: "Reverse-Grip Triceps Pushdown", category: "Arms", popularity: 31, image: "Reverse_Grip_Triceps_Pushdown" },
  { name: "Donkey Calf Raise", category: "Legs", popularity: 30, image: "Donkey_Calf_Raises" },
  { name: "Step-up", category: "Legs", popularity: 29, image: "Dumbbell_Step_Ups" },
  { name: "Glute Bridge", category: "Legs", popularity: 28, image: "Glute_Bridge" },
  { name: "Bird Dog", category: "Core", popularity: 27, image: "Bird_Dog" },
  { name: "Superman", category: "Back", popularity: 26, image: "Superman" },
  { name: "Push-up", category: "Chest", popularity: 25, image: "Push-Up" }
].map((item) => ({ ...item, id: item.image, image: `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/${item.image}/0.jpg` }));
const EXERCISE_DB_URL = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json";
const IMAGE_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";
const MUSCLE_CATEGORY: Record<string, string> = {
  chest: "Chest", pectorals: "Chest", lats: "Back", "middle back": "Back", "lower back": "Back", traps: "Back",
  shoulders: "Shoulders", deltoids: "Shoulders", biceps: "Arms", triceps: "Arms", forearms: "Arms",
  quadriceps: "Legs", hamstrings: "Legs", glutes: "Legs", calves: "Legs", abductors: "Legs", adductors: "Legs",
  abdominals: "Core", obliques: "Core",
};


const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const CATEGORIES = ["All", "Chest", "Back", "Shoulders", "Arms", "Legs", "Core"];

export const Route = createFileRoute("/_authenticated/workouts")({
  head: () => ({ meta: [{ title: "SPLIT — REPUNIT" }, { name: "description", content: "Build, save and share your training split." }] }),
  component: WorkoutsPage,
});

function WorkoutsPage() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [workoutDay, setWorkoutDay] = useState("Monday");
  const [visibility, setVisibility] = useState<"public" | "private" | "followers">("private");
  const [sets, setSets] = useState("3");
  const [reps, setReps] = useState("8-12");
  const [rest, setRest] = useState("90");
  const [draftExercises, setDraftExercises] = useState<WorkoutExerciseDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const builderRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [category, setCategory] = useState("All");

  const exerciseDbQuery = useQuery({
    queryKey: ["repunit-exercise-library"],
    enabled: pickerOpen,
    staleTime: 1000 * 60 * 60 * 24,
    queryFn: async () => {
      const response = await fetch(EXERCISE_DB_URL);
      if (!response.ok) throw new Error("Exercise library could not be loaded.");
      return await response.json() as ExerciseDbEntry[];
    },
  });

  const plansQuery = useQuery({
    queryKey: ["workout-plans", user.id],
    queryFn: async () => {
      const { data, error } = await db.from("workout_plans").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Plan[];
    },
  });
  const subscriptionQuery = useQuery({
    enabled: false,
    queryKey: ["subscription", user.id],
    queryFn: async () => {
      const { data, error } = await db.from("user_subscriptions").select("status").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const isPro = true;

  const exercisesQuery = useQuery({
    queryKey: ["workout-plan-exercises", expanded],
    enabled: !!expanded,
    queryFn: async () => {
      const { data, error } = await db.from("workout_plan_exercises").select("*").eq("plan_id", expanded!).order("position");
      if (error) throw error;
      return (data ?? []) as PlanExercise[];
    },
  });

  const fullCatalog = useMemo(() => {
    const source = exerciseDbQuery.data;
    if (!source?.length) return CATALOG;
    const featured = CATALOG.flatMap((item) => {
      const match = source.find((exercise) => exercise.id === item.id);
      if (!match?.images?.[0]) return [];
      const muscle = (match.primaryMuscles ?? [])[0]?.toLowerCase() ?? "";
      return [{ name: match.name, category: MUSCLE_CATEGORY[muscle] ?? item.category, popularity: item.popularity, image: IMAGE_BASE + match.images[0] }];
    });
    const featuredNames = new Set(featured.map((item) => item.name));
    const additional = source
      .filter((exercise) => exercise.category === "strength" && exercise.images?.[0] && !featuredNames.has(exercise.name))
      .map((exercise) => {
        const muscle = (exercise.primaryMuscles ?? [])[0]?.toLowerCase() ?? "";
        return { name: exercise.name, category: MUSCLE_CATEGORY[muscle] ?? "Other", popularity: 0, image: IMAGE_BASE + exercise.images![0] };
      });
    return [...featured, ...additional];
  }, [exerciseDbQuery.data]);

  const filteredCatalog = useMemo(() => fullCatalog
    .filter((item) => category === "All" || item.category === category)
    .filter((item) => item.name.toLowerCase().includes(exerciseSearch.toLowerCase()))
    .sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name)), [fullCatalog, category, exerciseSearch]);

  function addExercise(name: string) {
    const setCount = Number(sets);
    const restSeconds = Number(rest);
    if (!Number.isInteger(setCount) || setCount < 1 || setCount > 30 || !reps.trim() || !Number.isInteger(restSeconds) || restSeconds < 0 || restSeconds > 1800) {
      toast.error("Use 1–30 sets, enter reps and set rest between 0 and 1800 seconds.");
      return;
    }
    setDraftExercises((items) => [...items, { exercise_name: name, sets: setCount, reps: reps.trim(), rest_seconds: restSeconds }]);
    setPickerOpen(false);
    setExerciseSearch("");
  }

  async function createPlan() {
    if (plansQuery.isError) {
      toast.error("Workout limits could not be checked. Reload the page and try again.");
      return;
    }
    if (!isPro && (plansQuery.data?.length ?? 0) >= 3) {
      toast.error("Free accounts can save up to 3 workout plans. Upgrade to PRO for unlimited plans.");
      return;
    }
    if (saving || !validWorkoutDraft(title, draftExercises)) {
      toast.error("Check the day title, exercise names, sets and reps before saving.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const { error } = await db.rpc("update_workout_plan", {
          _plan_id: editingId, _title: title.trim(), _day: workoutDay,
          _visibility: visibility, _exercises: draftExercises,
        });
        if (error) throw error;
        await qc.invalidateQueries({ queryKey: ["workout-plan-exercises", editingId] });
        setEditingId(null); setBuilderOpen(false);
        setTitle(""); setWorkoutDay("Monday"); setDraftExercises([]); setVisibility("private");
        await qc.invalidateQueries({ queryKey: ["workout-plans", user.id] });
        toast.success("SPLIT day updated.");
        return;
      }
      let planResult = await db.from("workout_plans").insert({
        user_id: user.id, title: title.trim(), workout_day: workoutDay, visibility,
      }).select("id").single();

      // If PostgREST has not refreshed the optional weekday column yet, retry
      // with the database default so saving a split is not blocked by its cache.
      if (planResult.error && /workout_day.*(schema cache|column)|column.*workout_day/i.test(planResult.error.message ?? "")) {
        planResult = await db.from("workout_plans").insert({
          user_id: user.id, title: title.trim(), visibility,
        }).select("id").single();
      }
      const { data: plan, error } = planResult;
      if (error) throw error;
      const { error: exerciseError } = await db.from("workout_plan_exercises").insert(
        draftExercises.map((item, index) => ({ ...item, plan_id: plan.id, position: index }))
      );
      if (exerciseError) {
        const { error: cleanupError } = await db.from("workout_plans").delete().eq("id", plan.id);
        if (cleanupError) throw new Error("The workout was created but could not be completed. Refresh the page before trying again.");
        throw exerciseError;
      }
      setTitle(""); setWorkoutDay("Monday"); setDraftExercises([]); setVisibility("private"); setBuilderOpen(false);
      await qc.invalidateQueries({ queryKey: ["workout-plans", user.id] });
      toast.success("SPLIT day saved.");
    } catch {
      toast.error("Could not save your workout. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  async function editPlan(plan: Plan) {
    if (saving || (draftExercises.length > 0 && !window.confirm("Replace the current draft with this SPLIT day?"))) return;
    setSaving(true);
    try {
      const { data, error } = await db.from("workout_plan_exercises").select("*").eq("plan_id", plan.id).order("position");
      if (error) throw error;
      setTitle(plan.title); setWorkoutDay(plan.workout_day || "Monday"); setVisibility(plan.visibility);
      setDraftExercises((data ?? []).map((item: PlanExercise) => ({
        exercise_name: item.exercise_name, sets: item.sets, reps: item.reps,
        rest_seconds: item.rest_seconds, notes: item.notes,
      })));
      setEditingId(plan.id);
      setBuilderOpen(true);
      requestAnimationFrame(() => builderRef.current?.scrollIntoView({ block: "start", behavior: "auto" }));
    } catch { toast.error("Could not load this SPLIT day for editing."); }
    finally { setSaving(false); }
  }

  function cancelEdit() {
    setEditingId(null); setTitle(""); setWorkoutDay("Monday"); setVisibility("private"); setDraftExercises([]); setBuilderOpen(false);
  }

  async function deletePlan(plan: Plan) {
    if (!window.confirm("Remove this SPLIT day?")) return;
    try {
      const { error } = await db.from("workout_plans").delete().eq("id", plan.id).eq("user_id", user.id);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["workout-plans", user.id] });
      toast.success("Workout deleted.");
    } catch {
      toast.error("Could not delete this workout. Check your connection and try again.");
    }
  }

  const plans = plansQuery.data ?? [];
  return (
    <PageShell>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div><p className="eyebrow">TRAINING PLAN</p><h1 className="font-stat mt-1 text-4xl uppercase leading-none sm:text-5xl">SPLIT<span className="text-primary">.</span></h1></div>
        {!builderOpen && <Button variant="hero" size="sm" onClick={() => setBuilderOpen(true)}><Plus className="mr-1.5 h-4 w-4" />New day</Button>}
      </div>

      {builderOpen && <section ref={builderRef} className="mb-5 scroll-mt-20 rounded-xl border border-border bg-card p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wider text-primary">{editingId ? "Editing day" : "New day"}</span><button type="button" aria-label="Close day editor" onClick={() => editingId ? cancelEdit() : setBuilderOpen(false)} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button></div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Plus className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">{editingId ? "Edit SPLIT day" : "Build your weekly SPLIT"}</h2></div><div className="flex items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{plans.length} SPLIT days saved</span>{!isPro && plans.length >= 3 && <Button asChild size="sm" variant="hero"><Link to="/pricing">Go PRO</Link></Button>}</div></div>
        {subscriptionQuery.isLoading && <p className="mb-4 text-xs text-muted-foreground">Checking your account plan…</p>}
        {subscriptionQuery.isError && <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3"><p className="text-sm text-muted-foreground">Your account plan could not be checked. Saving is paused until this is resolved.</p><Button className="mt-2" size="sm" variant="line" onClick={() => void subscriptionQuery.refetch()}>Try again</Button></div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Day title</label><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. Push day / Upper body" /></div>
          <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Day</label><select value={workoutDay} onChange={(e) => setWorkoutDay(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{DAYS.map((day) => <option key={day}>{day}</option>)}</select></div>
        </div>
        <div className="mt-3"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Who can see this SPLIT?</label><select value={visibility} onChange={(e) => setVisibility(e.target.value as typeof visibility)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:max-w-sm"><option value="private">Private — only me</option><option value="public">Public — everyone</option><option value="followers">Friends</option></select></div>

        <div className="mt-6 rounded-xl border border-border bg-background/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Exercises</h3></div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{draftExercises.length} added</span></div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div><label className="mb-1 block text-xs text-muted-foreground">Sets</label><Input value={sets} onChange={(e) => setSets(e.target.value)} inputMode="numeric" /></div>
            <div><label className="mb-1 block text-xs text-muted-foreground">Reps</label><Input value={reps} onChange={(e) => setReps(e.target.value)} maxLength={20} /></div>
            <div className="hidden" aria-hidden="true"><Input value={rest} onChange={(e) => setRest(e.target.value)} inputMode="numeric" /></div>
          </div>
          <Button type="button" variant="hero" className="w-full" onClick={() => setPickerOpen(true)}><Plus className="mr-2 h-4 w-4" />Add exercise</Button>
          {draftExercises.length > 0 ? <ol className="mt-4 space-y-2">{draftExercises.map((item, i) => <li key={i} className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3 text-sm"><b className="min-w-0 flex-1">{i + 1}. {item.exercise_name}</b><label className="flex items-center gap-1 text-xs">Sets<Input aria-label={`Sets for ${item.exercise_name}`} type="number" min={1} max={30} value={item.sets} onChange={(event) => setDraftExercises((all) => all.map((entry, index) => index === i ? { ...entry, sets: Number(event.target.value) } : entry))} className="w-16" /></label><label className="flex items-center gap-1 text-xs">Reps<Input aria-label={`Reps for ${item.exercise_name}`} maxLength={20} value={item.reps} onChange={(event) => setDraftExercises((all) => all.map((entry, index) => index === i ? { ...entry, reps: event.target.value } : entry))} className="w-20" /></label><button onClick={() => setDraftExercises((all) => all.filter((_, index) => index !== i))} aria-label="Remove exercise" className="rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" /></button></li>)}</ol> : <p className="mt-4 rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No exercises added yet.</p>}
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center"><Button variant="hero" disabled={saving || plansQuery.isLoading || plansQuery.isError || subscriptionQuery.isLoading || subscriptionQuery.isError || (!isPro && plans.length >= 3)} onClick={createPlan}>{saving ? "Saving…" : editingId ? "Save changes" : "Save SPLIT day"}</Button>{editingId && <Button variant="line" disabled={saving} onClick={cancelEdit}>Cancel edit</Button>}</div>
      </section>}

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-hidden p-0">
          <DialogHeader className="border-b border-border p-5 pb-3"><DialogTitle className="text-left text-xl">Exercise library</DialogTitle></DialogHeader>
          <div className="space-y-3 px-5 pt-3">
            <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={exerciseSearch} onChange={(e) => setExerciseSearch(e.target.value)} placeholder="Search exercises…" className="pl-9" /></div>
            <div className="flex gap-2 overflow-x-auto pb-1">{CATEGORIES.map((item) => <button key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${category === item ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{item}</button>)}</div>
          </div>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto p-5 pt-2">
            {filteredCatalog.map((item) => <button key={item.name} onClick={() => addExercise(item.name)} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-2 text-left transition hover:border-primary/60 hover:bg-elevated">
              <div className="relative h-[76px] w-[88px] shrink-0 overflow-hidden rounded-lg bg-muted"><img src={item.image} alt={item.name} loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; e.currentTarget.nextElementSibling?.classList.remove("hidden"); e.currentTarget.nextElementSibling?.classList.add("flex"); }} /><div className="absolute inset-0 hidden items-center justify-center text-muted-foreground"><Dumbbell className="h-6 w-6" /></div></div>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{item.name}</span><span className="mt-1 block text-xs text-muted-foreground">{item.category}</span></span>
              <Plus className="mr-2 h-5 w-5 shrink-0 text-primary" />
            </button>)}
            {exerciseDbQuery.isError ? <div className="py-8 text-center"><p className="text-sm text-muted-foreground">The full exercise library could not be loaded. You can still use the built-in exercises below.</p><Button className="mt-3" size="sm" variant="line" onClick={() => void exerciseDbQuery.refetch()}>Try again</Button></div> : filteredCatalog.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{exerciseDbQuery.isLoading ? "Loading exercises…" : "No exercises found."}</p>}
          </div>
        </DialogContent>
      </Dialog>

      <section className="mt-4">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Your days</h2><span className="text-xs text-muted-foreground">{plans.length} saved</span></div>
        {plansQuery.isLoading && !plansQuery.data ? <p className="text-muted-foreground">Loading SPLIT…</p> : plansQuery.isError && !plansQuery.data ? <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4"><p className="font-semibold text-destructive">Your SPLIT could not be loaded.</p><p className="mt-1 text-sm text-muted-foreground">Check your connection and try again. Your saved SPLIT has not been changed.</p><Button className="mt-3" size="sm" variant="line" onClick={() => void plansQuery.refetch()}>Try again</Button></div> : plans.length === 0 ? <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground"><Dumbbell className="mx-auto mb-3 h-8 w-8" />No SPLIT yet.</div> : (
          <div className="grid items-start gap-2 sm:grid-cols-2">{plans.map((plan) => <article key={plan.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
            <div className="flex items-center gap-3">
              <button type="button" aria-expanded={expanded === plan.id} onClick={() => setExpanded(expanded === plan.id ? null : plan.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Dumbbell className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-bold">{plan.title}</span><span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{plan.workout_day || "Monday"}</span><span className="inline-flex items-center gap-1">{plan.visibility === "private" ? <Lock className="h-3 w-3" /> : plan.visibility === "public" ? <Globe className="h-3 w-3" /> : <Users className="h-3 w-3" />}{plan.visibility === "followers" ? "Friends" : plan.visibility}</span></span></span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${expanded === plan.id ? "rotate-180" : ""}`} />
              </button>
            </div>
            {expanded === plan.id && <div className="mt-3 flex gap-2 border-t border-border pt-3">
              <Button size="sm" variant="line" disabled={saving} onClick={() => void editPlan(plan)}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button>
              <Button size="sm" variant="ghost" onClick={() => void deletePlan(plan)}><Trash2 className="mr-1.5 h-3.5 w-3.5" />Remove</Button>
            </div>}
            {expanded === plan.id && <div className="mt-3 space-y-2">{exercisesQuery.isLoading && !exercisesQuery.data ? <p className="text-sm text-muted-foreground">Loading exercises…</p> : exercisesQuery.isError && !exercisesQuery.data ? <div className="rounded-lg bg-background p-3"><p className="text-sm text-muted-foreground">Exercises could not be loaded.</p><Button className="mt-2" size="sm" variant="line" onClick={() => void exercisesQuery.refetch()}>Try again</Button></div> : (exercisesQuery.data ?? []).length === 0 ? <p className="rounded-lg bg-background p-3 text-sm text-muted-foreground">No exercises in this SPLIT day yet.</p> : (exercisesQuery.data ?? []).map((ex, i) => <div key={ex.id} className="rounded-lg bg-background p-3 text-sm"><b>{i + 1}. {ex.exercise_name}</b><p className="text-muted-foreground">{ex.sets} sets × {ex.reps}</p></div>)}</div>}
          </article>)}</div>
        )}
      </section>
    </PageShell>
  );
}
