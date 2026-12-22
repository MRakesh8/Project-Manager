export interface DetectedTechnology {
  name: string;
  category: string;
  version: string | null;
  evidenceFile: string;
}

export interface RepositoryAnalysisInput {
  readmeText?: string | null;
  files: Record<string, string | undefined>;
}

export interface RepositoryAnalysisResult {
  summaryFromReadme: string | null;
  technologies: DetectedTechnology[];
  packageManagers: string[];
  hasContainerization: boolean;
}

const MAX_FILE_BYTES = 256 * 1024;

const NPM_PACKAGE_RULES: Array<{ pkg: string; name: string; category: string }> = [
  { pkg: 'next', name: 'Next.js', category: 'Framework' },
  { pkg: 'react', name: 'React', category: 'Frontend' },
  { pkg: 'vue', name: 'Vue.js', category: 'Frontend' },
  { pkg: 'svelte', name: 'Svelte', category: 'Frontend' },
  { pkg: 'express', name: 'Express', category: 'Backend' },
  { pkg: 'fastify', name: 'Fastify', category: 'Backend' },
  { pkg: '@nestjs/core', name: 'NestJS', category: 'Backend' },
  { pkg: 'tailwindcss', name: 'Tailwind CSS', category: 'Frontend' },
  { pkg: 'drizzle-orm', name: 'Drizzle ORM', category: 'ORM' },
  { pkg: 'prisma', name: 'Prisma', category: 'ORM' },
  { pkg: '@prisma/client', name: 'Prisma', category: 'ORM' },
  { pkg: 'zod', name: 'Zod', category: 'Library' },
  { pkg: 'typescript', name: 'TypeScript', category: 'Language' },
  { pkg: 'bullmq', name: 'BullMQ', category: 'Infrastructure' },
  { pkg: 'ioredis', name: 'Redis Client (ioredis)', category: 'Library' },
  { pkg: 'pg', name: 'PostgreSQL Driver (pg)', category: 'Library' },
  { pkg: 'openai', name: 'OpenAI SDK', category: 'AI API' },
  { pkg: '@google/genai', name: 'Gemini SDK', category: 'AI API' },
  { pkg: 'stripe', name: 'Stripe SDK', category: 'Payment API' },
  { pkg: 'vitest', name: 'Vitest', category: 'DevOps' },
  { pkg: 'playwright', name: 'Playwright', category: 'DevOps' },
];

const PYTHON_PACKAGE_RULES: Array<{ pattern: RegExp; name: string; category: string }> = [
  { pattern: /^fastapi\b/im, name: 'FastAPI', category: 'Backend' },
  { pattern: /^django\b/im, name: 'Django', category: 'Framework' },
  { pattern: /^flask\b/im, name: 'Flask', category: 'Backend' },
  { pattern: /^sqlalchemy\b/im, name: 'SQLAlchemy', category: 'ORM' },
  { pattern: /^pydantic\b/im, name: 'Pydantic', category: 'Library' },
  { pattern: /^pytest\b/im, name: 'pytest', category: 'DevOps' },
  { pattern: /^torch\b/im, name: 'PyTorch', category: 'AI / ML' },
  { pattern: /^openai\b/im, name: 'OpenAI SDK', category: 'AI API' },
];

function extractSafeReadmeSummary(readmeText: string | null | undefined): string | null {
  if (!readmeText) return null;
  const bounded = readmeText.slice(0, MAX_FILE_BYTES);
  const lines = bounded
    .replace(/<[^>]*>/g, ' ') // strip raw HTML tags
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('!['));

  const firstParagraph = lines.slice(0, 3).join(' ').replace(/\s+/g, ' ').trim();
  if (!firstParagraph) return null;
  return firstParagraph.slice(0, 280);
}

/**
 * Safely analyzes static repository manifest files and README text without executing any code.
 */
export function analyzeRepositoryContents(input: RepositoryAnalysisInput): RepositoryAnalysisResult {
  const technologies = new Map<string, DetectedTechnology>();
  const packageManagers = new Set<string>();
  let hasContainerization = false;

  const addTech = (tech: DetectedTechnology) => {
    const key = `${tech.name.toLowerCase()}::${tech.category.toLowerCase()}`;
    if (!technologies.has(key)) {
      technologies.set(key, tech);
    }
  };

  const pkgJsonRaw = input.files['package.json'];
  if (pkgJsonRaw && pkgJsonRaw.length <= MAX_FILE_BYTES) {
    try {
      const pkg = JSON.parse(pkgJsonRaw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        packageManager?: string;
      };
      const allDeps: Record<string, string> = {
        ...(pkg.dependencies ?? {}),
        ...(pkg.devDependencies ?? {}),
      };
      for (const rule of NPM_PACKAGE_RULES) {
        if (allDeps[rule.pkg]) {
          addTech({
            name: rule.name,
            category: rule.category,
            version: allDeps[rule.pkg] ?? null,
            evidenceFile: 'package.json',
          });
        }
      }
      if (pkg.packageManager?.startsWith('pnpm')) packageManagers.add('pnpm');
      else if (pkg.packageManager?.startsWith('yarn')) packageManagers.add('yarn');
      else packageManagers.add('npm');
    } catch {
      // Ignore malformed package.json safely
    }
  }

  for (const pyFile of ['requirements.txt', 'pyproject.toml'] as const) {
    const content = input.files[pyFile];
    if (content && content.length <= MAX_FILE_BYTES) {
      packageManagers.add(pyFile === 'pyproject.toml' ? 'poetry/pip' : 'pip');
      for (const rule of PYTHON_PACKAGE_RULES) {
        if (rule.pattern.test(content)) {
          addTech({
            name: rule.name,
            category: rule.category,
            version: null,
            evidenceFile: pyFile,
          });
        }
      }
    }
  }

  if (input.files['go.mod']) {
    packageManagers.add('go modules');
    addTech({ name: 'Go', category: 'Backend', version: null, evidenceFile: 'go.mod' });
  }
  if (input.files['Cargo.toml']) {
    packageManagers.add('cargo');
    addTech({ name: 'Rust', category: 'Backend', version: null, evidenceFile: 'Cargo.toml' });
  }
  if (input.files['pom.xml'] || input.files['build.gradle']) {
    const evidenceFile = input.files['pom.xml'] ? 'pom.xml' : 'build.gradle';
    packageManagers.add(input.files['pom.xml'] ? 'maven' : 'gradle');
    addTech({ name: 'Java / JVM', category: 'Backend', version: null, evidenceFile });
  }
  if (input.files['composer.json']) {
    packageManagers.add('composer');
    addTech({ name: 'PHP', category: 'Backend', version: null, evidenceFile: 'composer.json' });
  }
  if (input.files['Dockerfile']) {
    hasContainerization = true;
    addTech({ name: 'Docker', category: 'DevOps', version: null, evidenceFile: 'Dockerfile' });
  }
  if (input.files['docker-compose.yml'] || input.files['docker-compose.yaml']) {
    hasContainerization = true;
    const evidenceFile = input.files['docker-compose.yml']
      ? 'docker-compose.yml'
      : 'docker-compose.yaml';
    addTech({ name: 'Docker Compose', category: 'DevOps', version: null, evidenceFile });
  }

  return {
    summaryFromReadme: extractSafeReadmeSummary(input.readmeText),
    technologies: Array.from(technologies.values()),
    packageManagers: Array.from(packageManagers),
    hasContainerization,
  };
}
