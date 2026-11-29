import type { FloorContent } from "./contract.ts";

export interface GraphIssue {
  sceneId?: string;
  message: string;
}

export function validateFloor(content: FloorContent, linkedSceneIds: string[] = []): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const scenes = Array.isArray(content.scenes) ? content.scenes : [];
  if (scenes.length < 2) {
    issues.push({ message: "至少要有两个场景，才能拼成一层可以走进的梦。" });
    return issues;
  }
  const ids = new Set<string>();
  for (const scene of scenes) {
    if (!scene.id || ids.has(scene.id)) {
      issues.push({ message: `场景 id 重复或为空：${scene.title || "未命名"}` });
    }
    ids.add(scene.id);
    if (!scene.title.trim()) issues.push({ sceneId: scene.id, message: "有场景没有标题。" });
    if (!scene.text.trim()) issues.push({ sceneId: scene.id, message: `「${scene.title || "未命名"}」没有场景文字。` });
    if (!scene.imageKey) issues.push({ sceneId: scene.id, message: `「${scene.title}」没有绑定画面。` });
    else if (!content.images?.[scene.imageKey]) {
      issues.push({ sceneId: scene.id, message: `「${scene.title}」绑定的画面不存在。` });
    }
  }

  const entry = scenes[0];
  const reachable = new Set<string>();
  const queue = entry ? [entry.id, ...linkedSceneIds] : [];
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
    if (!reachable.has(scene.id)) {
      issues.push({ sceneId: scene.id, message: `「${scene.title}」从入口走不到，是一条断头路。` });
    }
    for (const choice of scene.choices) {
      if (!ids.has(choice.next)) {
        issues.push({ sceneId: scene.id, message: `「${scene.title}」的选择「${choice.label}」指向不存在的场景。` });
      }
      if (!choice.label.trim()) issues.push({ sceneId: scene.id, message: `「${scene.title}」有选择没有文字。` });
    }
  }

  const decisions = scenes.filter((scene) => scene.choices.length > 0).length;
  const endings = scenes.filter((scene) => scene.choices.length === 0).length;
  if (decisions === 0) issues.push({ message: "至少需要一个可以做出选择的场景。" });
  if (endings === 0) issues.push({ message: "至少需要一个结局场景，玩家才有地方停下来。" });
  if (decisions < 2) issues.push({ message: "至少要有两个分岔场景，这一层才算有分支。" });
  if (endings < 2) issues.push({ message: "至少要有两个不同结局，用来承接不同选择。" });

  const boundEndings = new Set<string>();
  for (const achievement of content.achievements ?? []) {
    const targetSceneId =
      achievement.endingSceneId ?? (achievement.condition?.type === "ending" ? achievement.condition.sceneId : "");
    if (!targetSceneId) continue;
    const scene = scenes.find((item) => item.id === targetSceneId);
    if (!scene || scene.choices.length > 0) {
      issues.push({ message: `成就「${achievement.name}」指向的隐藏结局不存在。` });
      continue;
    }
    if (boundEndings.has(targetSceneId)) {
      issues.push({ message: `结局「${scene.title}」绑定了不止一项成就。` });
    }
    boundEndings.add(targetSceneId);
  }
  return issues;
}

export function issuesText(issues: GraphIssue[]): string {
  return issues.map((issue) => issue.message).join(" ");
}
