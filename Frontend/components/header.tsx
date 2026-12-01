"use client"

import { useState } from "react"
import { Tabs, TabsTrigger, TabsList } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { useAuth0 } from "@auth0/auth0-react"
import AuthModal from "@/components/AuthModal"
import "./header.css"

type Props = {
    battleMode: "singles" | "doubles"
    setBattleMode: (mode: "singles" | "doubles") => void
    sidebarOpen: boolean
    setSidebarOpen: (sidebar: boolean) => void
    levelCapInput: string
    setLevelCapInput: (input: string) => void
    levelCap: number | null
    onSetAllP1Levels: (level: number) => Promise<boolean>
}

export default function Header({
    battleMode, setBattleMode, sidebarOpen, setSidebarOpen,
    levelCapInput, setLevelCapInput, levelCap, onSetAllP1Levels,
}: Props) {
    const [authModalOpen, setAuthModalOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [isSettingLevels, setIsSettingLevels] = useState(false);
    const { isAuthenticated, isLoading, user, logout } = useAuth0();

    const confirmSetLevels = async () => {
        if (levelCap === null) return
        setIsSettingLevels(true)
        const succeeded = await onSetAllP1Levels(levelCap)
        setIsSettingLevels(false)
        if (succeeded) setConfirmOpen(false)
    }

    const levelCapControls = (
        <div className="header-level-cap">
            <label htmlFor="level-cap-input" className="header-level-cap-label">Level cap</label>
            <input
                id="level-cap-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                placeholder="—"
                value={levelCapInput}
                onChange={(event) => setLevelCapInput(event.target.value)}
                className="header-level-cap-input"
                aria-invalid={levelCapInput !== "" && levelCap === null}
                data-testid="level-cap-input"
            />
            <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={levelCap === null}
                onClick={() => setConfirmOpen(true)}
                className="header-set-levels-button"
                data-testid="set-p1-levels-button"
            >
                {levelCap === null ? "Set all P1 levels" : `Set all P1 to Lv ${levelCap}`}
            </Button>
        </div>
    )

    return (
        <>
            <div className="header-bar">
                <Button variant="outline" size="sm" className="relative z-[60]" onClick={() => setSidebarOpen(!sidebarOpen)}>
                    ☰ Tools
                </Button>

                <h1 className="header-title">
                    Pokemon Battle Simulator!!
                </h1>

                <div className="header-auth-section">
                    {levelCapControls}
                    {!isLoading && !isAuthenticated && (
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => setAuthModalOpen(true)}
                            className="header-login-button"
                            data-testid="header-login-button"
                        >
                            Log In
                        </Button>
                    )}
                    {!isLoading && isAuthenticated && (
                        <>
                            {user?.picture && (
                                <img
                                    src={user.picture}
                                    alt={user.name ?? 'User avatar'}
                                    className="header-avatar"
                                />
                            )}
                            <span className="header-username">
                                {user?.name}
                            </span>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}
                                className="header-logout-button"
                            >
                                Log Out
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <div className="header-battle-mode-row">
                <Tabs value={battleMode} onValueChange={(v) => setBattleMode(v as "singles" | "doubles")}>
                    <TabsList className="header-battle-mode-tabs">
                        <TabsTrigger value="singles">Singles</TabsTrigger>
                        <TabsTrigger value="doubles">Doubles</TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>

            <Dialog open={confirmOpen} onOpenChange={(open) => { if (!isSettingLevels) setConfirmOpen(open) }}>
                <DialogContent data-testid="set-p1-levels-dialog">
                    <DialogHeader>
                        <DialogTitle>Set every P1 Pokémon to Lv {levelCap}?</DialogTitle>
                        <DialogDescription>
                            This changes all Pokémon in all of your boxes and your current P1 team.
                            Their stats will be recalculated. This can&apos;t be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="header-confirm-actions">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={isSettingLevels}
                            onClick={() => setConfirmOpen(false)}
                            className="header-confirm-button"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={isSettingLevels}
                            onClick={confirmSetLevels}
                            className="header-confirm-button"
                            data-testid="confirm-set-p1-levels"
                        >
                            {isSettingLevels ? "Setting levels…" : "Set levels"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            <AuthModal open={authModalOpen} onOpenChange={setAuthModalOpen} />
        </>
    );
}
