/**
 * Demo seed. Creates a single account flagged as `isDemo` with clearly fictional
 * jobs (also flagged as `isDemo`) so the product can be explored before real
 * sources are connected. Production data always comes from the user and from the
 * official job-board APIs configured in /settings.
 */
import { PrismaClient, SkillCategory, SeniorityLevel, WorkMode, LanguageLevel, ApplicationStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { computeMatch, recommendationFor } from "../src/lib/match/engine";
import { loadCandidate } from "../src/lib/candidate";

const prisma = new PrismaClient();

const DEMO_EMAIL = "demo@jobpilot.app";
const DEMO_PASSWORD = "jobpilot123";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    create: { email: DEMO_EMAIL, name: "Ana Demo", passwordHash, isDemo: true },
    update: { passwordHash, isDemo: true },
  });

  await prisma.profile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      headline: "Desenvolvedora Backend Python",
      city: "São Paulo",
      state: "SP",
      country: "Brasil",
      phone: "+55 11 90000-0000",
      linkedinUrl: "https://linkedin.com/in/ana-demo",
      githubUrl: "https://github.com/ana-demo",
      summary:
        "Desenvolvedora backend com foco em Python, APIs e dados. Experiência em times de produto e integrações de larga escala.",
      onboardingDone: true,
      onboardingStep: 7,
    },
    update: { onboardingDone: true },
  });

  await prisma.experience.deleteMany({ where: { userId: user.id } });
  await prisma.experience.createMany({
    data: [
      {
        userId: user.id,
        company: "Fintech Demo",
        role: "Desenvolvedora Backend Pleno",
        contractType: "CLT",
        startDate: new Date("2022-03-01"),
        current: true,
        location: "São Paulo, SP",
        responsibilities: "APIs em FastAPI, integrações com gateways de pagamento, observabilidade e testes automatizados.",
        achievements: "Reduziu o tempo de resposta médio das APIs de 800ms para 220ms.",
        technologies: ["Python", "FastAPI", "PostgreSQL", "Docker", "AWS"],
      },
      {
        userId: user.id,
        company: "Agência Demo",
        role: "Desenvolvedora Backend Júnior",
        contractType: "CLT",
        startDate: new Date("2020-01-01"),
        endDate: new Date("2022-02-01"),
        location: "Remoto",
        responsibilities: "Manutenção de APIs Django, scripts de ETL e sustentação de bancos relacionais.",
        technologies: ["Python", "Django", "MySQL", "Git"],
      },
    ],
  });

  await prisma.education.deleteMany({ where: { userId: user.id } });
  await prisma.education.create({
    data: {
      userId: user.id,
      course: "Ciência da Computação",
      institution: "Universidade Demo",
      degree: "Bacharelado",
      startDate: new Date("2016-02-01"),
      endDate: new Date("2019-12-01"),
    },
  });

  const skills: { name: string; category: SkillCategory; level: number; years: number }[] = [
    { name: "Python", category: SkillCategory.LANGUAGE, level: 5, years: 5 },
    { name: "SQL", category: SkillCategory.LANGUAGE, level: 4, years: 5 },
    { name: "FastAPI", category: SkillCategory.FRAMEWORK, level: 4, years: 3 },
    { name: "Django", category: SkillCategory.FRAMEWORK, level: 4, years: 3 },
    { name: "PostgreSQL", category: SkillCategory.DATABASE, level: 4, years: 4 },
    { name: "AWS", category: SkillCategory.CLOUD, level: 3, years: 2 },
    { name: "Docker", category: SkillCategory.TOOL, level: 4, years: 3 },
    { name: "Scrum", category: SkillCategory.METHODOLOGY, level: 4, years: 4 },
    { name: "Comunicação", category: SkillCategory.SOFT_SKILL, level: 4, years: 5 },
  ];
  for (const skill of skills) {
    await prisma.skill.upsert({
      where: { userId_name_category: { userId: user.id, name: skill.name, category: skill.category } },
      create: { userId: user.id, ...skill },
      update: { level: skill.level, years: skill.years },
    });
  }

  for (const language of [
    { name: "Português", level: LanguageLevel.NATIVE },
    { name: "Inglês", level: LanguageLevel.ADVANCED },
  ]) {
    await prisma.language.upsert({
      where: { userId_name: { userId: user.id, name: language.name } },
      create: { userId: user.id, ...language },
      update: { level: language.level },
    });
  }

  await prisma.certification.deleteMany({ where: { userId: user.id } });
  await prisma.certification.create({
    data: {
      userId: user.id,
      name: "AWS Certified Cloud Practitioner",
      institution: "Amazon Web Services",
      issuedAt: new Date("2023-06-01"),
    },
  });

  await prisma.careerGoal.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      targetRole: "Desenvolvedora Backend Sênior",
      alternativeRoles: ["Engenheira de Dados", "Tech Lead Backend"],
      minSalary: 12000,
      desiredSalary: 16000,
      workModes: [WorkMode.REMOTE, WorkMode.HYBRID],
      cities: ["São Paulo"],
      desiredTechs: ["Python", "AWS", "Kubernetes"],
      interestAreas: ["Fintech", "SaaS"],
      availability: "Imediata",
      contractTypes: ["CLT", "PJ"],
      seniority: SeniorityLevel.SENIOR,
    },
    update: {},
  });

  const demoJobs = [
    {
      externalId: "demo-1",
      title: "Engenheiro(a) Backend Python Sênior",
      company: "Nimbus Demo",
      location: "Remoto",
      workMode: WorkMode.REMOTE,
      seniority: SeniorityLevel.SENIOR,
      salaryMin: 14000,
      salaryMax: 18000,
      description:
        "Vaga fictícia de demonstração. Time de plataforma responsável por APIs de alto volume. Requisitos: Python, FastAPI, PostgreSQL, AWS, testes automatizados. Desejável: Kubernetes, Kafka. Inglês intermediário para documentação.",
      technologies: ["Python", "FastAPI", "PostgreSQL", "AWS", "Kubernetes"],
      requiredSkills: ["Python", "FastAPI", "PostgreSQL", "AWS"],
      desiredSkills: ["Kubernetes", "Kafka"],
      languageReq: "Inglês intermediário",
    },
    {
      externalId: "demo-2",
      title: "Pessoa Engenheira de Dados Pleno",
      company: "Orion Demo",
      location: "São Paulo, SP",
      workMode: WorkMode.HYBRID,
      seniority: SeniorityLevel.MID,
      salaryMin: 11000,
      salaryMax: 14000,
      description:
        "Vaga fictícia de demonstração. Construção de pipelines de dados. Requisitos: Python, SQL, Airflow. Desejável: dbt, Spark.",
      technologies: ["Python", "SQL", "Airflow", "dbt"],
      requiredSkills: ["Python", "SQL", "Airflow"],
      desiredSkills: ["dbt", "Spark"],
    },
    {
      externalId: "demo-3",
      title: "Desenvolvedor(a) Full Stack Node/React",
      company: "Vela Demo",
      location: "Remoto",
      workMode: WorkMode.REMOTE,
      seniority: SeniorityLevel.MID,
      salaryMin: 9000,
      salaryMax: 12000,
      description:
        "Vaga fictícia de demonstração. Produto SaaS B2B. Requisitos: Node.js, React, TypeScript. Desejável: AWS, testes E2E.",
      technologies: ["Node.js", "React", "TypeScript", "AWS"],
      requiredSkills: ["Node.js", "React", "TypeScript"],
      desiredSkills: ["AWS"],
    },
  ];

  const jobs = [];
  for (const job of demoJobs) {
    const existing = await prisma.job.findFirst({ where: { ownerId: user.id, externalId: job.externalId } });
    const record = existing
      ? await prisma.job.update({ where: { id: existing.id }, data: { ...job, isDemo: true } })
      : await prisma.job.create({
          data: { ...job, ownerId: user.id, isDemo: true, publishedAt: new Date(), currency: "BRL" },
        });
    jobs.push(record);
  }

  const snapshot = await loadCandidate(user.id);
  for (const job of jobs) {
    const breakdown = computeMatch(snapshot, job);
    await prisma.jobMatch.upsert({
      where: { userId_jobId: { userId: user.id, jobId: job.id } },
      create: {
        userId: user.id,
        jobId: job.id,
        score: breakdown.score,
        breakdown,
        recommendation: recommendationFor(breakdown),
      },
      update: { score: breakdown.score, breakdown, recommendation: recommendationFor(breakdown) },
    });
  }

  const resume =
    (await prisma.resume.findFirst({ where: { userId: user.id } })) ??
    (await prisma.resume.create({ data: { userId: user.id, name: "Currículo base", isPrimary: true } }));

  await prisma.resumeVersion.upsert({
    where: { resumeId_version: { resumeId: resume.id, version: 1 } },
    create: {
      resumeId: resume.id,
      version: 1,
      label: "Versão inicial",
      generatedBy: "seed",
      content: {
        headline: "Desenvolvedora Backend Python",
        summary: snapshot.profile?.summary ?? "",
        highlightedSkills: ["Python", "FastAPI", "PostgreSQL", "AWS"],
        experiences: [],
        education: [],
        certifications: [],
        languages: ["Português", "Inglês"],
        keywordsUsed: [],
        notes: [],
      },
    },
    update: {},
  });

  const targetJob = jobs[0];
  const application = await prisma.application.upsert({
    where: { userId_jobId: { userId: user.id, jobId: targetJob.id } },
    create: {
      userId: user.id,
      jobId: targetJob.id,
      resumeId: resume.id,
      status: ApplicationStatus.HR_INTERVIEW,
      appliedAt: new Date(Date.now() - 7 * 86400000),
      nextActionAt: new Date(Date.now() + 2 * 86400000),
      contactName: "Recrutadora Demo",
      notes: "Processo de demonstração.",
    },
    update: {},
  });

  const events = await prisma.applicationEvent.count({ where: { applicationId: application.id } });
  if (!events) {
    await prisma.applicationEvent.createMany({
      data: [
        { applicationId: application.id, toStatus: ApplicationStatus.SENT, title: "Candidatura enviada" },
        {
          applicationId: application.id,
          fromStatus: ApplicationStatus.SENT,
          toStatus: ApplicationStatus.HR_INTERVIEW,
          title: "Entrevista com RH agendada",
        },
      ],
    });
  }

  console.log(`Seed concluído. Login demo: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
