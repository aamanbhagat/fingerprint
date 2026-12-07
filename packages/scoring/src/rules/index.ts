import type { Rule } from '../types';
import { networkRules } from './network';
import { locationRules } from './location';
import { consistencyRules } from './consistency';
import { tamperingRules } from './tampering';
import { automationRules } from './automation';

export const RULES: Rule[] = [...networkRules, ...locationRules, ...consistencyRules, ...tamperingRules, ...automationRules];
