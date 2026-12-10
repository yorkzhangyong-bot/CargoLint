"""Feature 026 (step 2): a line that is only a generic product noun of data/rules/generic_product_nouns.json is flagged
Vague by rule, before the model judgement, as feature 001's FR-008 lists are: each language half of the description is
empty or a listed noun, punctuation and spaces aside. The flag cites the list and the noun. The list starts with 冷却液
alone. The rule, the check tool, the store's source and the clerk's label.

Traceability: 026/FR-019, 026/SC-007."""
from __future__ import annotations

import json

import pytest

from agent.config import RULES_DIR
from agent.schemas import FlagKind, LineStatus, RuleSource, SourceKind
from rag.rules import RuleSet, check_rules
from tests.ui import harness as h
from tools.check_description import check_one
from tools.common import LineText
from ui import view

pytestmark = pytest.mark.unit

SHIPPED = RuleSet.load(RULES_DIR)


class NoModel:
    def call(self, *args, **kwargs):
        raise AssertionError("a listed noun is flagged with no model call")


def test_the_shipped_list_holds_one_noun():
    data = json.loads((RULES_DIR / "generic_product_nouns.json").read_text(encoding="utf-8"))
    assert data["list"] == "generic_product_nouns" and [e["term"] for e in data["entries"]] == ["冷却液"]


@pytest.mark.parametrize("zh, en", [("冷却液", ""), (" 冷却液。", ""), ("冷却液！", " "), ("冷 却 液", "")])
def test_a_line_that_is_only_the_noun_is_vague_by_rule(zh, en):
    m = check_rules(zh, en, SHIPPED)
    assert (m.kind, m.rule_source, m.matched_term, m.list_name) == (
        FlagKind.vague, RuleSource.generic_product_nouns, "冷却液", "generic_product_nouns")
    assert m.reason == ("\"冷却液\" alone is on the generic product nouns list: its HS code depends on a composition or "
                        "use the line does not state")
    assert m.ask_for == ["material", "product_name", "use"]


@pytest.mark.parametrize("zh, en", [
    ("冷却液 矿物油含量大于70%", ""),     # coolant-1: its HS-6 does not depend on the use (SC-007)
    ("没有矿物基础油的冷却液", ""),        # coolant-2: a known limitation, left to the judgement
    ("发动机冷却液", ""),
    ("冷却液，乙二醇型", ""),              # a noun the rest of the line qualifies
    ("", "Coolant"),                      # no English noun is listed yet
    ("冷却液", "Coolant"),                 # nor is the English half of a bilingual line
])
def test_a_line_with_more_than_a_listed_noun_is_left_to_the_judgement(zh, en):
    assert check_rules(zh, en, SHIPPED) is None


def test_the_firm_list_still_comes_first():
    assert check_rules("礼品", "", SHIPPED).kind == FlagKind.stop_word


def test_a_rule_set_without_the_list_flags_nothing_new(rules):
    assert rules.generic is None and check_rules("冷却液", "", rules) is None   # the test fixtures have no list


def test_the_check_flags_the_noun_before_any_model_call():
    out = check_one(LineText(line_no=1, text_zh="冷却液", text_en=""), SHIPPED, NoModel())
    assert out.status == LineStatus.checked
    assert (out.flag.kind, out.flag.rule_source, out.flag.matched_term) == (
        FlagKind.vague, RuleSource.generic_product_nouns, "冷却液")
    assert out.flag.pure_stop_word is False


def test_the_store_cites_the_list_and_the_clerk_reads_its_label():
    store = h._store()
    n = h._add(store, "", "冷却液")
    store.update_check(n, check_one(LineText(line_no=n, text_zh="冷却液", text_en=""), SHIPPED, NoModel()))
    v = store.get_line(n).current
    assert [(s.id, s.kind) for s in v.sources] == [("generic:冷却液", SourceKind.generic_rule)]
    assert view._rule_label(v.flag) == "generic product noun"
