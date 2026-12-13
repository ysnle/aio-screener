export const AI_KNOWLEDGE_RETRIEVAL_VERSION = 'ai-knowledge-retrieval.v1';

const ALLOWED_SURFACES = Object.freeze(new Set(['principles', 'atlas-foundations', 'nathan-frameworks', 'integrated-frameworks']));
const STOP_WORDS = Object.freeze(new Set([
  '그리고', '하지만', '대한', '대해', '에서', '으로', '하는', '어떻게', '무엇', '설명', '분석', '알려줘',
  'the', 'and', 'for', 'with', 'what', 'how', 'does', 'explain', 'analysis'
]));

function clean(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function tokens(value) {
  const normalized = clean(value).toLowerCase().replace(/[^0-9a-z가-힣%+./-]+/g, ' ');
  return [...new Set(normalized.split(/\s+/).filter((token) => token.length > 1 && !STOP_WORDS.has(token)))];
}

// Korean questions attach particles and endings ("연준이", "거품이", "터지면"), and the exact-substring match
// missed the article that says "연준" or "거품". A token also matches through its stem with one trailing ending removed.
const KOREAN_ENDING = /(?:으로|에서|에게|까지|부터|처럼|이라|이면|하면|이나|줄까|할까|일까|인가|이다|들이|들은|들을|이|가|은|는|을|를|에|의|도|로|면|까|과|와)$/;
function tokenForms(token) {
  const stem = /[가-힣]$/.test(token) ? token.replace(KOREAN_ENDING, '') : token;
  return stem !== token && stem.length > 1 ? [token, stem] : [token];
}

function compact(value, limit) {
  const text = clean(value);
  if (text.length <= limit) return text;
  return `${text.slice(0, Math.max(0, limit - 1)).trim()}…`;
}

function articleText(article) {
  const summary = article?.summary || {};
  return clean([
    article?.articleId, article?.lessonId, article?.surface, article?.title,
    ...(Array.isArray(article?.conceptIds) ? article.conceptIds : []),
    summary.definition, summary.mechanism, summary.example, summary.counterScenario,
    summary.visualization, ...(Array.isArray(article?.keywords) ? article.keywords : [])
  ].join(' ')).toLowerCase();
}

function suppliedMaterialArticles(referenceRegistry) {
  const claims = referenceRegistry?.claimLedger?.claims;
  const nathanThreads = referenceRegistry?.nathanThreads;
  const sourceById = new Map([
    ...(Array.isArray(referenceRegistry?.sourceObservations) ? referenceRegistry.sourceObservations : []),
    ...(Array.isArray(referenceRegistry?.sourceExtensions?.observations) ? referenceRegistry.sourceExtensions.observations : []),
    ...(Array.isArray(referenceRegistry?.mediaAudit) ? referenceRegistry.mediaAudit : []),
    ...(Array.isArray(nathanThreads?.threads) ? nathanThreads.threads : [])
  ].map((source) => [String(source.id || ''), source]));
  const claimArticles = (Array.isArray(claims) ? claims : []).filter((claim) => claim?.id && claim?.materialElement).map((claim) => Object.freeze({
    articleId: `supplied-material:${claim.id}`,
    lessonId: `supplied-materials:${claim.id}`,
    surface: 'principles',
    title: claim.materialElement,
    conceptIds: Object.freeze([]),
    authoringStatus: claim.status === 'HYPOTHESIS_UNVERIFIED' ? 'UNVERIFIED_REFERENCE' : 'STRUCTURED_REFERENCE',
    publication: 'EDUCATIONAL_REFERENCE_ONLY',
    reviewedAt: claim.observedOn || referenceRegistry.updatedAt || referenceRegistry.reviewedAt || '',
    keywords: Object.freeze([
      claim.claimType,
      ...(Array.isArray(claim.indicatorInputs) ? claim.indicatorInputs : []),
      ...(Array.isArray(claim.allowedConsumers) ? claim.allowedConsumers : [])
    ].filter(Boolean).map(String).slice(0, 16)),
    route: Object.freeze({
      routeId: 'principles',
      deepLink: `?researchClaim=${encodeURIComponent(claim.id)}`,
      verificationRouteId: 'principles',
      verificationLabel: '공급 자료 claim 원장',
      metric: 'reference-claim',
      timeframe: claim.timeframe || ''
    }),
    sources: Object.freeze((Array.isArray(claim.sourceRefs) ? claim.sourceRefs : []).map((sourceRef) => {
      const source = sourceById.get(String(sourceRef));
      return source?.sourceUrl ? {
        id: source.id,
        publisher: source.author || source.label || '',
        title: source.summary || source.label || '',
        url: source.sourceUrl,
        allowedUse: 'REFERENCE_ONLY',
        directness: source.status === 'DIRECT_READ' ? 'DIRECT_READ' : 'CANDIDATE_REVIEW_REQUIRED'
      } : null;
    }).filter(Boolean)),
    summary: Object.freeze({
      definition: claim.observation || '',
      mechanism: claim.mechanism || '',
      example: claim.chartTechnique || '',
      counterScenario: [claim.invalidation, claim.counterclaim].filter(Boolean).join(' '),
      visualization: [claim.indicatorInputs?.join(' · '), claim.timeframe].filter(Boolean).join(' | ')
    })
  }));
  const frameworkArticles = (Array.isArray(nathanThreads?.frameworks) ? nathanThreads.frameworks : []).map((framework) => Object.freeze({
    articleId: `nathan-frameworks:${framework.id}`,
    lessonId: `nathan-framework:${framework.id}`,
    surface: 'nathan-frameworks',
    title: framework.title,
    conceptIds: Object.freeze([`nathan-frameworks:${framework.id}`]),
    authoringStatus: 'STRUCTURED_REFERENCE',
    publication: 'EDUCATIONAL_REFERENCE_ONLY',
    reviewedAt: nathanThreads.reviewedAt || referenceRegistry.updatedAt || referenceRegistry.reviewedAt || '',
    keywords: Object.freeze([
      framework.claimType,
      ...(Array.isArray(framework.inputs) ? framework.inputs : []),
      ...(Array.isArray(framework.allowedConsumers) ? framework.allowedConsumers : [])
    ].filter(Boolean).map(String).slice(0, 16)),
    route: Object.freeze({
      routeId: 'principles',
      deepLink: `?nathanFramework=${encodeURIComponent(framework.id)}`,
      verificationRouteId: 'screener',
      verificationLabel: 'Nathan Previous Threads 구조 프레임',
      metric: 'reference-framework',
      timeframe: framework.timeframe || ''
    }),
    sources: Object.freeze((Array.isArray(framework.sourceRefs) ? framework.sourceRefs : []).map((sourceRef) => {
      const source = sourceById.get(String(sourceRef));
      return source?.xUrl ? {
        id: source.id,
        publisher: source.author || 'Nathan | Factomind',
        title: source.title || source.id,
        url: source.xUrl,
        allowedUse: 'REFERENCE_ONLY',
        directness: source.directRead ? 'DIRECT_READ' : 'CANDIDATE_REVIEW_REQUIRED'
      } : null;
    }).filter(Boolean)),
    summary: Object.freeze({
      definition: framework.thesis || '',
      mechanism: framework.mechanism || '',
      example: Array.isArray(framework.inputs) ? framework.inputs.join(' · ') : '',
      counterScenario: [framework.invalidation, framework.counterclaim].filter(Boolean).join(' '),
      visualization: [framework.timeframe, framework.confirmation].filter(Boolean).join(' | ')
    })
  }));
  const extensionObservationIds = new Set((referenceRegistry?.sourceExtensions?.observations || []).map((source) => String(source.id || '')));
  const extensionArticles = (Array.isArray(referenceRegistry?.sections) ? referenceRegistry.sections : [])
    .filter((section) => section?.id && Array.isArray(section.sourceRefs) && section.sourceRefs.some((sourceRef) => extensionObservationIds.has(String(sourceRef))))
    .map((section) => Object.freeze({
      articleId: `supplied-framework:${section.id}`,
      lessonId: `supplied-frameworks:${section.id}`,
      surface: 'principles',
      title: section.title,
      conceptIds: Object.freeze([]),
      authoringStatus: 'STRUCTURED_REFERENCE',
      publication: 'EDUCATIONAL_REFERENCE_ONLY',
      reviewedAt: referenceRegistry.updatedAt || referenceRegistry.reviewedAt || '',
      keywords: Object.freeze([
        ...(Array.isArray(section.timeSeriesIds) ? section.timeSeriesIds : []),
        ...(Array.isArray(section.sourceRefs) ? section.sourceRefs : [])
      ].filter(Boolean).map(String).slice(0, 16)),
      route: Object.freeze({
        routeId: 'principles',
        deepLink: `?researchSection=${encodeURIComponent(section.id)}`,
        verificationRouteId: 'screener',
        verificationLabel: '통합 시장 데이터·증거 파이프라인',
        metric: 'reference-framework',
        timeframe: (section.timeSeriesIds || []).join(' · ')
      }),
      sources: Object.freeze([]),
      summary: Object.freeze({
        definition: section.thesis || '',
        mechanism: Array.isArray(section.steps) ? section.steps.join(' → ') : '',
        example: section.observe || '',
        counterScenario: section.invalidation || '',
        visualization: Array.isArray(section.timeSeriesIds) ? section.timeSeriesIds.join(' · ') : ''
      })
    }));
  return [...claimArticles, ...frameworkArticles, ...extensionArticles];
}

// Latin words match whole (a stray 'ai' inside 'qzxvai9w' is not an AI question); Korean words may carry particles.
const AI_QUERY_WORDS = /(?<![a-z0-9])(?:ai|gpu|hbm|compute|memory|chip|agent|capex|roic)(?![a-z0-9])|인공지능|모델|반도체|데이터센터|추론|학습|전력|냉각|가동률|수익화|병목/i;
function surfaceBoost(queryText, surface) {
  const ai = AI_QUERY_WORDS.test(queryText);
  const principles = /(시장\s*원리|경제|금리|물가|유동성|밸류에이션|재무|현금흐름|포트폴리오|리스크|사이클|거시|폭락|급락|하락|거품|바닥|연준|정책|재정|침체)/i.test(queryText);
  if (surface === 'atlas-foundations' && ai) return 6;
  if (surface === 'principles' && principles) return 6;
  return 0;
}

function scoreArticle(article, query, queryTokens) {
  const haystack = articleText(article);
  const title = clean(article?.title).toLowerCase();
  let score = 0;
  for (const token of queryTokens) {
    const forms = tokenForms(token);
    if (forms.some((form) => title.includes(form))) score += 8;
    else {
      const hit = forms.find((form) => haystack.includes(form));
      if (hit) score += hit.length >= 4 ? 3 : 2;
    }
  }
  if (title && query.toLowerCase().includes(title)) score += 12;
  // The surface preference only reorders documents the query actually hit; on its own it is not a match.
  return score > 0 ? score + surfaceBoost(query, article?.surface) : 0;
}

export function createAIKnowledgeIndex(articles = [], { suppliedMaterials = null } = {}) {
  const sourceArticles = [
    ...(Array.isArray(articles) ? articles : []),
    ...suppliedMaterialArticles(suppliedMaterials)
  ];
  const seen = new Set();
  return Object.freeze(sourceArticles
    .filter((article) => article && ALLOWED_SURFACES.has(article.surface) && article.articleId && article.title)
    .filter((article) => {
      const id = clean(article.articleId);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((article) => Object.freeze({
      articleId: clean(article.articleId),
      lessonId: clean(article.lessonId),
      surface: article.surface,
      title: clean(article.title),
      conceptIds: Object.freeze((Array.isArray(article.conceptIds) ? article.conceptIds : []).map(clean).filter(Boolean).slice(0, 8)),
      conceptLinkStatus: clean(article.conceptLinkStatus || 'UNMAPPED'),
      candidateConceptIds: Object.freeze((Array.isArray(article.candidateConceptIds) ? article.candidateConceptIds : []).map(clean).filter(Boolean).slice(0, 8)),
      candidateConceptStatus: 'TEXT_CANDIDATE',
      authoringStatus: clean(article.authoringStatus || 'UNREVIEWED_REFERENCE'),
      publication: clean(article.publication || 'EDUCATIONAL_REFERENCE_ONLY'),
      reviewedAt: clean(article.reviewedAt || ''),
      keywords: Object.freeze((Array.isArray(article.keywords) ? article.keywords : []).map(clean).filter(Boolean).slice(0, 16)),
      route: Object.freeze({
        routeId: clean(article.route?.routeId || (article.surface === 'principles' ? 'principles' : 'atlas')),
        deepLink: clean(article.route?.deepLink || ''),
        verificationRouteId: clean(article.route?.verificationRouteId || ''),
        verificationLabel: clean(article.route?.verificationLabel || ''),
        metric: clean(article.route?.metric || ''),
        timeframe: clean(article.route?.timeframe || '')
      }),
      sources: Object.freeze((Array.isArray(article.sources) ? article.sources : []).filter((source) => /^https:\/\//i.test(source?.url || '')).slice(0, 3).map((source) => Object.freeze({
        id: clean(source.id), publisher: clean(source.publisher), title: clean(source.title), url: clean(source.url), allowedUse: clean(source.allowedUse || 'REFERENCE_ONLY'), directness: clean(source.directness || 'CANDIDATE_REVIEW_REQUIRED')
      }))),
      summary: Object.freeze({
        definition: compact(article.summary?.definition, 620),
        mechanism: compact(article.summary?.mechanism, 720),
        example: compact(article.summary?.example, 440),
        counterScenario: compact(article.summary?.counterScenario, 440),
        visualization: compact(article.summary?.visualization, 220)
      })
    })));
}

export function retrieveAIKnowledge(index, query, { topK = 3, maxChars = 5200 } = {}) {
  const normalizedQuery = clean(query);
  if (!normalizedQuery) return Object.freeze({ matches: Object.freeze([]), context: '', audit: Object.freeze({ version: AI_KNOWLEDGE_RETRIEVAL_VERSION, retrieverVersion: AI_KNOWLEDGE_RETRIEVAL_VERSION, status: 'SKIPPED_EMPTY_QUERY', returned: 0 }) });
  const queryTokens = tokens(normalizedQuery);
  const limit = Number.isInteger(topK) && topK > 0 ? Math.min(5, topK) : 3;
  const contextLimit = Number.isInteger(maxChars) && maxChars >= 500 ? Math.min(20000, maxChars) : 5200;
  const ranked = (Array.isArray(index) ? index : [])
    .map((article) => ({ article, score: scoreArticle(article, normalizedQuery, queryTokens) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.article.articleId.localeCompare(b.article.articleId))
    .slice(0, limit);
  const lines = [
    '[AIO KNOWLEDGE REFERENCE v1]',
    'sourceKind=REFERENCE | currentClaimsAllowed=false | surfaces=개념·분석,산업 지도,구조 분석 프레임',
    'Rule: 아래 자료는 구조·개념·전달 경로를 설명하는 교육용 reference다. 현재 시장·기업·가격·규제 사실은 별도 LIVE/SNAPSHOT/Web Research 근거로 확인하라.',
    'Rule: authoringStatus가 검토 완료를 뜻하지 않으므로 반대 시나리오와 확인 항목을 함께 제시하고, 현재 사실이나 매매 결론으로 승격하지 마라.'
    ,'Rule: 참고 원문은 directness 후보 링크이며 개별 요약을 직접 입증한다고 간주하지 마라. 인용 전 원문 범위와 기준일을 다시 확인하라.'
  ];
  const matches = [];
  for (const row of ranked) {
    const article = row.article;
    const surfaceLabel = article.surface === 'principles' ? '개념·분석' : article.surface === 'atlas-foundations' ? '산업 지도 · AI 기초' : article.surface === 'integrated-frameworks' ? '통합 구조 프레임' : '구조 분석 프레임';
    const block = [
      `- [${surfaceLabel} · ${article.articleId}] ${article.title} | status=${article.authoringStatus} | reviewedAt=${article.reviewedAt || '미확인'}`,
      `  정의: ${article.summary.definition}`,
      `  작동 경로: ${article.summary.mechanism}`,
      article.summary.example ? `  적용 예시: ${article.summary.example}` : '',
      article.summary.counterScenario ? `  반대/한계: ${article.summary.counterScenario}` : '',
      `  지식 문서: ${article.route.deepLink || `route=${article.route.routeId} lesson=${article.lessonId}`}`,
      article.route.verificationRouteId ? `  전문 화면 검증: route=${article.route.verificationRouteId} metric=${article.route.metric || 'unspecified'} timeframe=${article.route.timeframe || 'unspecified'}` : '',
      article.sources.length ? `  출처 감사: ${article.sources.length}개 후보·직접성은 별도 검토` : ''
    ].filter(Boolean).join('\n');
    // A long document that does not fit is skipped; a shorter one ranked below it may still fit.
    if (`${lines.join('\n')}\n${block}`.length > contextLimit) continue;
    lines.push(block);
    matches.push(Object.freeze({ ...article, score: row.score }));
  }
  const status = matches.length ? 'READY_REFERENCE_ONLY' : 'NO_RELEVANT_MATCH';
  return Object.freeze({
    matches: Object.freeze(matches),
    context: matches.length ? `\n\n${lines.join('\n')}\n` : '',
    audit: Object.freeze({
      version: AI_KNOWLEDGE_RETRIEVAL_VERSION,
      retrieverVersion: AI_KNOWLEDGE_RETRIEVAL_VERSION,
      status,
      queryTokenCount: queryTokens.length,
      indexed: Array.isArray(index) ? index.length : 0,
      returned: matches.length,
      articleIds: Object.freeze(matches.map((match) => match.articleId)),
      sourceKind: 'REFERENCE',
      currentClaimsAllowed: false
    })
  });
}

function waitForKnowledge(promise, signal) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const abort = () => reject(Object.assign(new Error('knowledge_cancelled'), { name: 'AbortError' }));
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

// S5 (ADR-0003): the retriever does not fetch. The composition root (src/app/bootstrap.js) hands it loadIndex, which reads
// the index through the data layer's artifact loader; the AI layer keeps only the wait bound and the shared retry.
export function createAIKnowledgeRetriever({ loadIndex = null, timeoutMs = 7000, suppliedMaterials = null } = {}) {
  let indexPromise = null;
  let lastAudit = Object.freeze({ version: AI_KNOWLEDGE_RETRIEVAL_VERSION, retrieverVersion: AI_KNOWLEDGE_RETRIEVAL_VERSION, status: 'NOT_LOADED', returned: 0 });
  const load = async () => {
    if (!indexPromise) {
      if (typeof loadIndex !== 'function') throw new Error('knowledge_loader_unavailable');
      const controller = new AbortController();
      let timer;
      const pending = Promise.race([Promise.resolve().then(() => loadIndex({ signal: controller.signal }))
        // suppliedMaterials may be a loader: the corpus is a lazy chunk, and a failed load keeps the article index.
        .then(async (payload) => createAIKnowledgeIndex(payload?.articles || [], {
          suppliedMaterials: typeof suppliedMaterials === 'function' ? await Promise.resolve().then(suppliedMaterials).catch(() => null) : suppliedMaterials
        })),
      new Promise((_, reject) => { timer = setTimeout(() => {
        reject(new Error('knowledge_index_timeout'));
        controller.abort();
      }, Number.isInteger(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, 60000) : 7000); })])
        .catch((error) => {
          if (indexPromise === pending) indexPromise = null;
          throw error;
        }).finally(() => clearTimeout(timer));
      indexPromise = pending;
    }
    return indexPromise;
  };
  const buildContext = async (query, options = {}) => {
    const signal = options?.signal;
    const cancelled = () => Object.freeze({
      matches: Object.freeze([]),
      context: '',
      audit: Object.freeze({ version: AI_KNOWLEDGE_RETRIEVAL_VERSION, retrieverVersion: AI_KNOWLEDGE_RETRIEVAL_VERSION, status: 'CANCELLED', returned: 0 })
    });
    if (signal?.aborted) {
      lastAudit = cancelled().audit;
      return cancelled();
    }
    try {
      // A caller can leave promptly without cancelling the shared index load
      // for another chat. Failed/time-limited loads remain retryable.
      const result = retrieveAIKnowledge(await waitForKnowledge(load(), signal), query, options);
      if (signal?.aborted) {
        lastAudit = cancelled().audit;
        return cancelled();
      }
      lastAudit = result.audit;
      return result;
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') {
        lastAudit = cancelled().audit;
        return cancelled();
      }
      lastAudit = Object.freeze({ version: AI_KNOWLEDGE_RETRIEVAL_VERSION, retrieverVersion: AI_KNOWLEDGE_RETRIEVAL_VERSION, status: 'UNAVAILABLE', returned: 0, error: 'knowledge_index_unavailable' });
      return Object.freeze({ matches: Object.freeze([]), context: '', audit: lastAudit });
    }
  };
  const invalidate = () => { indexPromise = null; lastAudit = Object.freeze({ version: AI_KNOWLEDGE_RETRIEVAL_VERSION, retrieverVersion: AI_KNOWLEDGE_RETRIEVAL_VERSION, status: 'NOT_LOADED', returned: 0 }); };
  return Object.freeze({ load, buildContext, invalidate, getAudit: () => lastAudit });
}
