import {Award, Brain, Crown, Shield, Star, Trophy} from "lucide-react";
import React from "react";

export function getBadgeIcon(iconName?: string, badgeId?: number, className?: string) {
    className = className || "h-6 w-6";
    if (iconName === 'crown' && badgeId === 7) {
        className=`${className} text-yellow-500`
    }

    switch (iconName) {
        case 'award': return <Award className={className} />;
        case 'star': return <Star className={className} />;
        case 'shield': return <Shield className={className} />;
        case 'trophy': return <Trophy className={className} />;
        case 'brain': return <Brain className={className} />;
        case 'crown': return <Crown className={className} />;
        case 'premium': return <Crown className={`${className} text-yellow-500`} />;
        default: return <Award className={className} />;
    }
}