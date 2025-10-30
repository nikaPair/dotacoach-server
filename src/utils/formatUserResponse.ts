export interface UserResponse {
    id: string;
    email: string | null;
    steamId: string | null;
    steamDisplayName: string | null;
    steamAvatar: string | null;
    steamProfile: string | null;
    isAdmin: boolean;
}

type UserIdentifier = string | number | { toString(): string };

type UserLike = {
    _id: UserIdentifier | undefined;
    email?: string | null;
    steamId?: string | null;
    steamDisplayName?: string | null;
    steamAvatar?: string | null;
    steamProfile?: string | null;
    isAdmin?: boolean | null;
};

export const formatUserResponse = (
    user: UserLike,
    overrides: Partial<UserResponse> = {}
): UserResponse => {
    if (!user || !user._id) {
        throw new Error("Invalid user object provided to formatUserResponse");
    }

    const id = String(user._id);

    const base: UserResponse = {
        id,
        email: user.email ?? null,
        steamId: user.steamId ?? null,
        steamDisplayName: user.steamDisplayName ?? null,
        steamAvatar: user.steamAvatar ?? null,
        steamProfile: user.steamProfile ?? null,
        isAdmin: user.isAdmin ?? false,
    };

    const sanitizedOverrides: Partial<UserResponse> = {
        ...overrides,
    };

    (Object.keys(sanitizedOverrides) as Array<keyof UserResponse>).forEach(
        (key) => {
            if (sanitizedOverrides[key] === undefined) {
                delete sanitizedOverrides[key];
            }
        }
    );

    const merged: UserResponse = {
        ...base,
        ...sanitizedOverrides,
    };

    return {
        ...merged,
        isAdmin: merged.isAdmin ?? false,
    };
};
