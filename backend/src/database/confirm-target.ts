import readline from 'node:readline/promises';

// The person must type the exact database name, so a reflex "y" can never confirm a wrong target.
export async function confirmTarget(database: string): Promise<boolean> {
  if (!process.stdin.isTTY) {
    return false; // no interactive terminal: refuse instead of guessing
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`Type the database name "${database}" to continue: `);
    return answer.trim() === database;
  } finally {
    rl.close();
  }
}
