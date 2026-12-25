import type { Project } from '~/models/Project';

export function getProjectColors(projectCode: unknown, projects: Project[]) {
  // O formulário da tarefa troca `task.project` pelo nome do projeto: aceitar o id, o nome ou o objeto.
  const key =
    typeof projectCode === 'object' && projectCode ? (projectCode as { _id?: string })._id : projectCode;
  const project = projects.find((p) => p._id === key) ?? projects.find((p) => p.name && p.name === key);
  const color = project?.color ?? '';
  const main = /^#[0-9a-f]{6}$/i.test(color) ? color : '#888888';

  const adjustColor = (hex: string, amount: number) => {
    return (
      '#' +
      hex
        .replace(/^#/, '')
        .match(/.{2}/g)!
        .map((c) => {
          const v = Math.min(255, Math.max(0, parseInt(c, 16) + amount));
          return v.toString(16).padStart(2, '0');
        })
        .join('')
    );
  };

  return {
    light: main,
    main: adjustColor(main, -40),
    dark: adjustColor(main, -80),
  };
}
