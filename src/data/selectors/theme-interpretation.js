import { marketInterpretation } from './interpretation.js';
import { withThemePlaybook } from '../../domain/market/interpretation/market-interpretation.js';

export const themeInterpretation = (root, options) => withThemePlaybook(marketInterpretation(root, options));
