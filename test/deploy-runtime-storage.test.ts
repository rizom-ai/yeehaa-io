import { describe, expect, it } from "bun:test";

const packageConfig = (await Bun.file(
  new URL("../package.json", import.meta.url),
).json()) as Record<string, unknown>;
const dockerfile = await Bun.file(
  new URL("../deploy/Dockerfile", import.meta.url),
).text();
const tsconfig = (await Bun.file(
  new URL("../tsconfig.json", import.meta.url),
).json()) as Record<string, any>;
const deployConfig = await Bun.file(
  new URL("../config/deploy.yml", import.meta.url),
).text();
const deployWorkflowPath = new URL(
  "../.github/workflows/deploy.yml",
  import.meta.url,
);
const publishWorkflowPath = new URL(
  "../.github/workflows/publish-image.yml",
  import.meta.url,
);
const ciWorkflowPath = new URL("../.github/workflows/ci.yml", import.meta.url);
const deployWorkflow = await Bun.file(deployWorkflowPath).text();
const deployWorkflowConfig = Bun.YAML.parse(deployWorkflow) as Record<
  string,
  any
>;
const publishWorkflowConfig = Bun.YAML.parse(
  await Bun.file(publishWorkflowPath).text(),
) as Record<string, any>;
const ciWorkflowText = await Bun.file(ciWorkflowPath).text();
const ciWorkflowConfig = Bun.YAML.parse(ciWorkflowText) as Record<string, any>;

describe("deployment runtime storage", () => {
  it("uses one reviewed Bun version for development, CI, and runtime", () => {
    expect(packageConfig["packageManager"]).toBe("bun@1.5.0");
    expect(packageConfig).toMatchObject({
      dependencies: {
        "@rizom/brain": "0.2.0-alpha.1203",
        "@rizom/site": "0.2.0-alpha.261",
        react: "^19.2.7",
        "react-dom": "^19.2.7",
      },
      devDependencies: {
        "@types/react": "^19.2.17",
        "@types/react-dom": "^19.0.3",
      },
    });
    expect(
      (packageConfig["dependencies"] as Record<string, string>)["preact"],
    ).toBeUndefined();
    expect(tsconfig["compilerOptions"]["jsxImportSource"]).toBe("react");
    expect(ciWorkflowText).toContain("bun-version: 1.5.0");
    expect(dockerfile).toContain("ARG BUN_VERSION=1.5.0");
    expect(dockerfile).toContain(
      "oven/bun:${BUN_VERSION}-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d",
    );
  });

  it("installs the exact locked production graph", () => {
    expect(dockerfile).toContain("COPY package.json bun.lock ./");
    expect(dockerfile).toContain(
      "bun install --production --frozen-lockfile --ignore-scripts",
    );
  });

  it("keeps the provider binding private and published only as a digest", async () => {
    const pin = await Bun.file(new URL("../deploy/hosts/yeehaa-io.json", import.meta.url)).json();
    expect(pin).toEqual({ sha256: expect.stringMatching(/^[a-f0-9]{64}$/) });
  });

  it("pins the confirmed post-reprovision SSH host identity", async () => {
    const expectedHostKey = (
      await Bun.file(
        new URL("../deploy/ssh-host-key.sha256", import.meta.url),
      ).text()
    ).trim();
    expect(expectedHostKey).toBe(
      "SHA256:O4H13ugPhbYit8qcs5CKaXCdZInFaYLlWgEU88YH9O4",
    );
    // Deploy and the binary asset conversion trust the host through one
    // script, against the pinned fingerprint.
    const trustScript = await Bun.file(
      new URL("../deploy/scripts/trust-ssh-host.sh", import.meta.url),
    ).text();
    expect(deployWorkflow).toContain("test -s deploy/ssh-host-key.sha256");
    expect(deployWorkflow).toContain("bun deploy/scripts/verify-host.ts --check-kamal");
    const conversion = await Bun.file(new URL("../.github/workflows/binary-asset-conversion.yml", import.meta.url)).text();
    for (const workflow of [deployWorkflow, conversion]) {
      expect(workflow).not.toContain("--refresh-firewall");
      expect(workflow).toContain("github.ref == 'refs/heads/main'");
      expect(workflow).toContain('test -n "$DEPLOY_HOST_ENROLLMENT"');
      expect(workflow).toContain("DEPLOY_HOST_ENROLLMENT: ${{ secrets.DEPLOY_HOST_ENROLLMENT }}");
    }
    expect(deployWorkflow).not.toContain("docker logs");
    expect(deployWorkflow).toContain("/health/ready");
    expect(deployWorkflow).not.toContain("provision-server.ts");
    expect(deployWorkflow.indexOf("verify-host.ts")).toBeLessThan(deployWorkflow.indexOf("Update Cloudflare DNS"));
    expect(deployConfig).toContain("ENV.fetch('BRAIN_SSH_CONFIG')");
    const hook = await Bun.file(new URL("../.kamal/hooks/pre-deploy", import.meta.url)).text();
    expect(hook).toContain('scp -F "${BRAIN_SSH_CONFIG:');
    for (const command of deployWorkflow.matchAll(/\bssh [^\n]+/g)) {
      expect(command[0]).toContain('ssh -F "$BRAIN_SSH_CONFIG"');
    }
    expect(trustScript).toContain("deploy/ssh-host-key.sha256");
    expect(trustScript).toContain("StrictHostKeyChecking yes");
    for (const source of [deployWorkflow, trustScript]) {
      expect(source).not.toContain("StrictHostKeyChecking no");
      expect(source).not.toContain("UserKnownHostsFile /dev/null");
    }
  });

  it("gates replacement on the released canonical backup command", async () => {
    const backupScript = Bun.file(
      new URL("../deploy/scripts/create-predeploy-backup.ts", import.meta.url),
    );
    expect(await backupScript.exists()).toBe(true);
    const backupSource = await backupScript.text();
    expect(backupSource).toContain("brains-predeploy-backup-v1");
    expect(backupSource).toContain("VACUUM INTO");
    expect(backupSource).toContain("content-untracked.tar");
    const sshIndex = deployWorkflow.indexOf("- name: Verify enrolled server");
    expect(sshIndex).toBeGreaterThanOrEqual(0);
    expect(backupSource).toContain("BRAIN_SSH_CONFIG");
    const backupIndex = deployWorkflow.indexOf(
      "bun deploy/scripts/create-predeploy-backup.ts",
    );
    const deployIndex = deployWorkflow.indexOf("kamal setup --skip-push");
    expect(backupIndex).toBeGreaterThan(sshIndex);
    expect(deployIndex).toBeGreaterThan(backupIndex);
  });

  it("requires an applicable verified snapshot even on dispatch", () => {
    expect(deployWorkflow).not.toContain("skip_predeploy_backup");
    expect(deployWorkflow).toContain("${{ steps.backup.outputs.applicable }}");
    expect(deployWorkflow).toContain("${{ steps.backup.outputs.snapshot_id }}");
    const gate = deployWorkflow.indexOf('test "$APPLICABLE" = true && test -n "$SNAPSHOT_ID"');
    expect(gate).toBeGreaterThan(deployWorkflow.indexOf("create-predeploy-backup.ts"));
    expect(gate).toBeLessThan(deployWorkflow.indexOf("kamal setup --skip-push"));
  });

  it("passes the model key under the provider's name the brain reads", async () => {
    // Since @rizom/brain 0.2.0-alpha.730 (brains #927) each provider reads
    // its own key and AI_API_KEY is no longer read: the brain's OpenAI
    // models stop `brain start` without OPENAI_API_KEY.
    const envSchema = await Bun.file(
      new URL("../.env.schema", import.meta.url),
    ).text();
    expect(deployConfig).toMatch(/^ {4}- OPENAI_API_KEY$/m);
    expect(deployConfig).not.toMatch(/^ {4}- AI_API_KEY$/m);
    expect(envSchema).toMatch(
      /# @required @sensitive\nOPENAI_API_KEY=bitwarden\("17ee8ea6-6967-4b78-9087-b4420106cdd6"\)/,
    );
    expect(envSchema).not.toMatch(/^AI_(API|IMAGE)_KEY=/m);
  });

  it("supplies a persistent encryption key for Studio notifications via Bitwarden", async () => {
    const schema = await Bun.file(new URL("../.env.schema", import.meta.url)).text();
    expect(schema).toMatch(/# @required @sensitive\nBRAIN_ENCRYPTION_KEY=bitwarden\("[a-f0-9-]{36}"\)/);
    expect(deployConfig).toMatch(/^  secret:\n(?:    - \w+\n)*    - BRAIN_ENCRYPTION_KEY$/m);
  });

  it("persists auth state outside disposable containers", () => {
    expect(deployConfig).toContain("- /opt/brain-runtime:/app/data");
  });

  it("confirms provider acceptance while first-passkey setup is pending", () => {
    expect(deployWorkflow).toContain("setup_token_deliveries");
    expect(deployWorkflow).toContain(
      "Passkey setup email provider acceptance confirmed",
    );
  });

  it("keeps pull-request validation credential-free and non-deploying", () => {
    expect(ciWorkflowConfig["on"]["pull_request"]).toBeNull();
    expect(ciWorkflowConfig["permissions"]).toEqual({ contents: "read" });
    expect(ciWorkflowText).not.toContain("secrets.");
    expect(ciWorkflowText).not.toContain("docker/login-action");
    expect(ciWorkflowText).not.toContain("kamal");
  });

  it("loads the Varlock environment before exporting it, in Deploy and the conversion", async () => {
    const conversionConfig = Bun.YAML.parse(
      await Bun.file(
        new URL("../.github/workflows/binary-asset-conversion.yml", import.meta.url),
      ).text(),
    ) as Record<string, any>;
    const load =
      "bunx varlock@1.1.0 load --path .env.schema --format json --compact > /tmp/varlock-env.json\nbun deploy/scripts/export-varlock-env.ts /tmp/varlock-env.json\n";
    for (const steps of [
      deployWorkflowConfig["jobs"]["deploy"]["steps"],
      conversionConfig["jobs"]["convert"]["steps"],
    ] as { name?: string; run?: string }[][]) {
      expect(steps.find((step) => step.name === "Load env via varlock")?.run).toBe(load);
    }
  });

  it("publishes and deploys only from main or explicit dispatch", () => {
    expect(publishWorkflowConfig["on"]["pull_request"]).toBeUndefined();
    expect(publishWorkflowConfig["on"]["push"]).toEqual({
      branches: ["main"],
    });
    expect(deployWorkflowConfig["on"]["pull_request"]).toBeUndefined();
    expect(deployWorkflowConfig["on"]["workflow_run"]).toMatchObject({
      workflows: ["Publish Image"],
      branches: ["main"],
      types: ["completed"],
    });
  });
});
