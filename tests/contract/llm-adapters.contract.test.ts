import { FakeLLMAdapter } from "../../src/adapters/out/llm/fake/fake-llm.adapter.js";
import { describeLLMPortContract } from "./llm-port.contract.js";

// Always runs: no network, deterministic.
describeLLMPortContract("fake", () => new FakeLLMAdapter());
