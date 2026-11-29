// The chat-only window.AIO contracts: the failure shape, the quote evidence row, the per-request records, the tool and
// rights boundary, research retrieval, the untrusted-data block and the action permission (the chat-history policy names
// browser storage and installs from src/app/chat-globals.js).
// Only the chat reads them, so they load with it: src/app/chat-globals.js installs them when the panel module evaluates,
// before any panel code runs. The request pipeline (src/ai/response/request-pipeline.js) calls them only from panel
// sends, and the T-tests reach them after AIO.loadChat. Every function keeps its state on window.
import { installAIErrorContract } from './error-contract.js';
import { installAIQuoteEvidence } from './quote-evidence.js';
import { installAIRequestRecords } from './request-records.js';
import { installAIRequestBoundary } from '../policy/request-boundary.js';
import { installAIResearchRetrieval } from '../retrieval/research-retrieval.js';
import { installAIUntrustedBlock } from '../policy/untrusted-block.js';
import { installAIActionPermission } from '../policy/action-permission.js';

export function installChatContracts(root = globalThis) {
  installAIErrorContract(root);
  installAIQuoteEvidence(root);
  installAIRequestRecords(root);
  installAIRequestBoundary(root);
  installAIResearchRetrieval(root);
  installAIUntrustedBlock(root);
  installAIActionPermission(root);
  return root.AIO;
}
