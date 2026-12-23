import type { Story, Language } from '$lib/types';

export async function loadStories(language: Language): Promise<Story[]> {
	const response = await fetch(`/content/stories/${language}/index.json`);
	if (!response.ok) return [];
	return response.json();
}

export async function loadStory(id: string, language: Language): Promise<Story | null> {
	const response = await fetch(`/content/stories/${language}/${id}.json`);
	if (!response.ok) return null;
	return response.json();
}
