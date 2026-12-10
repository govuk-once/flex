import { routeContext } from "@domain";
import { userId } from "@tests/fixtures";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { throwUdpWriteError } from "./udp";

// Mock @domain so routeContext() returns a controlled context in each test
vi.mock("@domain", () => ({
  routeContext: vi.fn(),
}));

const mockLogger = {
  error: vi.fn(),
};

const options = {
  userId,
  conflictMessage: "Update rejected because a newer version already exists",
  failureMessage: "Failed to update user topics",
};

describe("throwUdpWriteError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(routeContext).mockReturnValue({ logger: mockLogger } as never);
  });

  it("logs the conflict message and throws a 409 Conflict when UDP responds with 409", () => {
    expect(() => throwUdpWriteError({ status: 409 }, options)).toThrow(
      expect.objectContaining({ status: 409 }),
    );

    expect(mockLogger.error).toHaveBeenCalledExactlyOnceWith(
      options.conflictMessage,
      { status: 409, userId },
    );
  });

  it("logs the failure message and throws a 502 BadGateway for any other error", () => {
    expect(() => throwUdpWriteError({ status: 500 }, options)).toThrow(
      expect.objectContaining({ status: 502 }),
    );

    expect(mockLogger.error).toHaveBeenCalledExactlyOnceWith(
      options.failureMessage,
      { status: 500, userId },
    );
  });
});
