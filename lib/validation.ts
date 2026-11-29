import type { DreamFloor } from "./types";

export function validateFloorContent(floor: DreamFloor): string[] {
  const issues: string[] = [];
  const scenes = Array.isArray(floor.scenes) ? floor.scenes : [];
  if (scenes.length < 2) {
    return ["至少要有两个场景，才能拼成一层可以走进的梦。"];
  }
  const ids = new Set<string>();
  for (const scene of scenes) {
    if (!scene.id || ids.has(scene.id)) issues.push(`场景 id 重复或为空：${scene.title || "未命名"}`);
    ids.add(scene.id);
    if (!scene.title.trim()) issues.push("有场景没有标题。");
    if (!scene.text.trim()) issues.push(`「${scene.title || "未命名"}」没有场景文字。`);
    if (!scene.imageKey) issues.push(`「${scene.title}」没有绑定画面。`);
    else if (!floor.images?.[scene.imageKey]) issues.push(`「${scene.title}」绑定的画面不存在。`);
  }

  const reachable = new Set<string>();
  const entry = scenes[0];
  const queue = entry ? [entry.id] : [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (reachable.has(current)) continue;
    reachable.add(current);
    const scene = scenes.find((item) => item.id === current);
    if (!scene) continue;
    for (const choice of scene.choices) {
      if (ids.has(choice.next) && !reachable.has(choice.next)) queue.push(choice.next);
    }
  }

  for (const scene of scenes) {
    if (!reachable.has(scene.id)) issues.push(`「${scene.title}」从入口走不到，是一条断头路。`);
    for (const choice of scene.choices) {
      if (!ids.has(choice.next)) issues.push(`「${scene.title}」的选择「${choice.label}」指向不存在的场景。`);
      if (!choice.label.trim()) issues.push(`「${scene.title}」有选择没有文字。`);
    }
  }

  const decisions = scenes.filter((scene) => scene.choices.length > 0).length;
  const endings = scenes.filter((scene) => scene.choices.length === 0).length;
  if (decisions < 2) issues.push("至少要有两个分岔场景，这一层才算有分支。");
  if (endings < 2) issues.push("至少要有两个不同结局，用来承接不同选择。");

  const bound = new Set<string>();
  for (const achievement of floor.achievements ?? []) {
    const targetSceneId =
      achievement.endingSceneId ?? (achievement.condition?.type === "ending" ? achievement.condition.sceneId : "");
    if (!targetSceneId) continue;
    const scene = scenes.find((item) => item.id === targetSceneId);
    if (!scene || scene.choices.length > 0) {
      issues.push(`成就「${achievement.name}」指向的隐藏结局不在这层梦里。`);
      continue;
    }
    if (bound.has(targetSceneId)) issues.push(`结局「${scene.title}」绑定了不止一项成就。`);
    bound.add(targetSceneId);
  }
  return issues;
}
