// Child repositories must not inherit a caller's hook/worktree Git overrides.
export function isolatedGitEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith('GIT_')));
}
