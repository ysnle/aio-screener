import type { StockDossier } from '@aio/contracts';

// The original profiles had no source for AI. Use independently reviewed issuer
// announcements, without attributing the original uncited text to the new source.
const evidence = [
  {
    symbol: 'AMGN', cik: '0000318154', title: 'Amgen · 단백질 설계와 AMPLIFY',
    url: 'https://www.amgen.com/stories/2025/12/bio-meets-tech-how-amgen-is-designing-the-medicines-of-tomorrow',
    upstream: 'Mila와 공동 개발한 단백질 언어 모델 AMPLIFY',
    position: '단백질 서열에서 기능을 예측하는 AI를 의약품 설계에 활용합니다.',
    downstream: '연구진의 후보 단백질 선별과 실험',
  },
  {
    symbol: 'MRK', cik: '0000310158', title: 'Merck · Mayo Clinic 공동 연구',
    url: 'https://www.merck.com/news/merck-and-mayo-clinic-announce-new-research-and-development-collaboration-to-support-ai-enabled-drug-discovery-and-precision-medicine/',
    upstream: 'Mayo Clinic과의 연구 협력과 임상 데이터',
    position: 'AI를 활용한 신약 발굴과 정밀의학 연구를 추진합니다.',
    downstream: '환자 특성에 맞는 치료법 연구',
  },
];

export function supplementClinicalAI(d: StockDossier) {
  const notes = d.research;
  if (!notes || notes.sections.some(s => s.key === 'aiChain') || notes.asOf < '2026-10-30') return;
  const source = evidence.find(e => e.symbol === d.symbol && e.cik === d.profile.secCik);
  if (!source) return;
  const id = 'clinical-ai';
  if (notes.sources.some(s => s.id === id)) return;
  notes.sources.push({ id, title: source.title, url: source.url });
  notes.sections.push({
    key: 'aiChain', references: [id], text: source.position,
    insight: { position: source.position, exposure: '신약 연구에 AI를 도입한 사례입니다. 의약품 매출을 AI 매출로 집계하지 않습니다.',
      upside: '후보를 좁히는 시간이 줄어드는지, 다음 임상 단계로 넘어가는 비율도 나아지는지 확인합니다.',
      risk: '예측이 좋아져도 환자에게 안전하고 효과적인지 임상시험으로 입증하는 과정이 남습니다.' },
  });
  d.valueChain.upstream = [source.upstream];
  d.valueChain.downstream = [source.downstream];
}
