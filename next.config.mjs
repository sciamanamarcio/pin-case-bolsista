/** @type {import('next').NextConfig} */
const nextConfig = {
  // O Next 16 cria sozinho um AGENTS.md (instruções para assistentes de IA) a cada `npm run dev`.
  // Não faz parte do projeto, então desligamos para manter o repositório limpo.
  agentRules: false,
  experimental: { agentUpgrade: false },
};
export default nextConfig;
